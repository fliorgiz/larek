#!/usr/bin/env python3
"""Превращает запись сессии Claude Code (JSONL) в читаемый Markdown.

Запуск: python3 export_history.py <session.jsonl> <out.md> "<заголовок>" [первая строка]

Четвёртый аргумент нужен, когда в записи есть посторонняя работа: тогда
в файл попадают только строки JSONL начиная с указанной (счёт с нуля).

Что попадает в файл: сообщения пользователя, текстовые ответы AI, вызовы
инструментов (кратко) и их результаты (обрезанные). Что вычищается: служебные
блоки system-reminder, домашний каталог и имя учётной записи, почтовые адреса,
телефоны, токены и ключи, идентификатор аккаунта в ссылках Google, а также
слова из переменной окружения HIDE_WORDS (через запятую).

Внутренние рассуждения модели инструмент не сохраняет. Часть промежуточных
реплик он хранит в виде коротких заметок о ходе работы: они попадают в файл
с пометкой «AI, заметка о ходе работы».
"""
import getpass
import json
import os
import re
import sys
from pathlib import Path

HOME = str(Path.home())
USER = getpass.getuser()
RESULT_LIMIT = 1200
INPUT_LIMIT = 1500
# Постановки задач другим сессиям и субагентам не обрезаются: это и есть промпты.
SYSTEM_MARKS = ("<side-sessions-event>", "<task-notification>", "[SYSTEM NOTIFICATION",
                "This session is being continued from a previous conversation", "The user hasn't heard from you")
BRIEF_TOOLS = ("Agent", "mcp__ccd_session__start_session")

PATTERNS = [
    (re.compile(r"<system-reminder>.*?</system-reminder>", re.S), ""),
    (re.compile(r"[?&]ouid=\d+"), ""),
    (re.compile(re.escape(HOME)), "~"),
    (re.compile(re.escape(USER)), "user"),
    (re.compile(r"gh[pousr]_[A-Za-z0-9]{20,}"), "[токен скрыт]"),
    (re.compile(r"github_pat_[A-Za-z0-9_]{20,}"), "[токен скрыт]"),
    (re.compile(r"sk-[A-Za-z0-9_-]{20,}"), "[ключ скрыт]"),
    (re.compile(r"(?i)(authorization: *(?:bearer|token) +)\S+"), r"\1[скрыто]"),
    (re.compile(r"(?<![\w.+-])(?!\d+\+fliorgiz@users\.noreply\.github\.com)(?!noreply@anthropic\.com)[\w.+-]+@[\w-]+(?:\.[\w-]+)+"), "[почта скрыта]"),
    (re.compile(r"(?<!\d)(?:\+7|8)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}(?!\d)"), "[телефон скрыт]"),
]


HIDE_WORDS = [w.strip() for w in os.environ.get("HIDE_WORDS", "").split(",") if w.strip()]
PATTERNS += [(re.compile(re.escape(w) + r"\w*", re.I), "[скрыто]") for w in HIDE_WORDS]
SKIP_MARKS = ("[Image:",)


def clean(text):
    for pattern, repl in PATTERNS:
        text = pattern.sub(repl, text)
    return text.strip()


def demote(text):
    """Заголовки внутри сообщения не должны ломать структуру файла."""
    return re.sub(r"(?m)^#{1,6} +(.+)$", r"**\1**", text)


def cut(text, limit):
    if len(text) <= limit:
        return text
    return text[:limit].rstrip() + f"\n… (обрезано, всего {len(text)} символов)"


def fence(text):
    ticks = "```"
    while ticks in text:
        ticks += "`"
    return f"{ticks}\n{text}\n{ticks}"


def tool_input(name, data):
    if name == "Bash":
        return data.get("command", "")
    if name in ("Write", "Edit", "Read"):
        head = data.get("file_path", "")
        if name == "Write":
            return f"{head}\n(содержимое файла: {len(data.get('content', ''))} символов, см. репозиторий)"
        if name == "Edit":
            return f"{head}\n--- было\n{data.get('old_string', '')}\n--- стало\n{data.get('new_string', '')}"
        return head
    if name in BRIEF_TOOLS:
        return data.get("prompt") or json.dumps(data, ensure_ascii=False, indent=1)
    return json.dumps(data, ensure_ascii=False, indent=1)


def result_text(content):
    if isinstance(content, str):
        return content
    parts = []
    for block in content or []:
        if block.get("type") == "text":
            parts.append(block.get("text", ""))
        elif block.get("type") == "image":
            parts.append("[изображение]")
    return "\n".join(parts)


def main():
    src, out, title = sys.argv[1], sys.argv[2], sys.argv[3]
    first = int(sys.argv[4]) if len(sys.argv) > 4 else 0
    lines = [f"# {title}", ""]
    step = 0
    for index, raw in enumerate(open(src, encoding="utf-8")):
        if index < first:
            continue
        row = json.loads(raw)
        kind = row.get("type")
        if kind not in ("user", "assistant"):
            continue
        content = row.get("message", {}).get("content")
        if isinstance(content, str):
            content = [{"type": "text", "text": content}]
        for block in content or []:
            btype = block.get("type")
            if btype in ("text", "thinking"):
                text = clean(block.get("text") or block.get("thinking") or "")
                if not text or text.startswith(SKIP_MARKS):
                    continue
                step += 1
                who = "AI" if btype == "text" else "AI, заметка о ходе работы"
                if kind == "user":
                    who = "Служебное сообщение приложения" if text.startswith(SYSTEM_MARKS) else "Пользователь"
                lines += [f"## {step}. {who}", "", demote(text), ""]
            elif btype == "tool_use":
                name = block.get("name", "")
                limit = 20000 if name in BRIEF_TOOLS else INPUT_LIMIT
                body = cut(clean(tool_input(name, block.get("input", {}))), limit)
                lines += [f"**AI вызывает инструмент `{name}`**", "", fence(body), ""]
            elif btype == "tool_result":
                body = cut(clean(result_text(block.get("content"))), RESULT_LIMIT)
                if body:
                    lines += ["Результат инструмента:", "", fence(body), ""]
    Path(out).write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{out}: {step} сообщений")


if __name__ == "__main__":
    main()
