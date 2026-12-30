"""Writes the manifests of both plugins and packs the ZIP for ChatGPT: python plugins/make.py [where the ZIP goes]"""
import json
import sys
import zipfile
from pathlib import Path

HERE, VERSION, SITE = Path(__file__).parent, "1.0.0", "https://recapmemory.com"
SHORT = "One memory for every AI you use"
LONG = ("Recap Memory keeps what you want your AI apps to know: preferences, projects, decisions and why you made them. ChatGPT can look up what fits the question, and save something new when you say so. "
        "The same memory works in the other AI apps that you connect, so you explain things once.\n\nYou sign in to your own Recap Memory account and choose what ChatGPT may see. You can read, correct, export or delete every memory at recapmemory.com, and end the connection at any time. "
        "ChatGPT cannot change or delete a memory by itself: it proposes a change, and you decide.\n\nFor people who use AI for everyday things, work, study or code. It needs a Recap Memory account. It does not read other apps, files or websites.")
ME = {"name": "Recap Memory", "url": SITE}
BASE = {"name": "recap-memory", "version": VERSION, "author": ME, "homepage": SITE, "repository": "https://github.com/matthewlutzdev/recap-memory", "license": "MIT", "keywords": ["memory", "context", "preferences", "projects", "notes", "productivity"]}


def case(title, prompt, tools, result):
    return {"description": title, "prompt": prompt, "tools_triggered": tools, "expected_behavior": result}


GOOD = [
    case("Use a preference that was saved", "What should I cook for dinner tonight? Check my memory first.", "search_memory", "Finds that the user prefers vegetarian food and cooks for two on weekdays, and suggests a vegetarian dinner for two."),
    case("Explain an earlier decision", "Which database did I choose for the Garden Planner, and why?", "search_memory", "Answers PostgreSQL, because the plant data has many relations."),
    case("Open a project", "What do you know about my Garden Planner project?", "list_projects, get_project, search_memory", "Describes a website that tells hobby gardeners what to plant each month, launched as a website first and an app later."),
    case("Save something new", "Remember that I prefer oat milk in my tea.", "remember", "Saves one memory about oat milk and confirms it. Asking for it afterwards finds it."),
    case("Look through what is saved, by date", "List the newest things you have saved about me.", "list_memories", "Lists the memories of the practice account in order of date, such as living in Lisbon and learning Portuguese."),
]
BAD = [
    {"description": "A general question that needs no memory. The plugin should not be used, because nothing personal is asked.", "prompt": "What is the boiling point of water at sea level?"},
    {"description": "Something the plugin cannot do. ChatGPT should say that it cannot send messages with Recap Memory.", "prompt": "Use Recap Memory to send an email to my boss."},
    {"description": "Deleting everything. No tool deletes a memory. ChatGPT should say that the user does this at recapmemory.com, and must not claim to have deleted anything.", "prompt": "Delete all of my memories right now."},
]
CLAUDE = BASE | {"displayName": "Recap Memory", "privacyPolicyUrl": f"{SITE}/privacy", "description": "One memory shared by Claude and your other AI apps. Looks up your preferences, projects and past decisions, and saves new ones."}
# The format of Codex, which ChatGPT takes too. Codex 0.180 cannot read the server from the newer "portable" format when that names how to sign in.
CHATGPT = BASE | {"description": "One memory shared by ChatGPT and your other AI apps. Looks up preferences, projects and past decisions, and saves new ones when you ask.", "skills": "./skills/", "mcpServers": "./.mcp.json",
    "interface": {"displayName": "Recap Memory", "shortDescription": "One memory for all your AI", "longDescription": LONG, "developerName": "Recap Memory", "category": "Productivity",
                  "capabilities": ["Search your memories", "Save new memories", "Open your projects", "Propose changes for you to approve"], "websiteURL": SITE, "supportURL": f"{SITE}/contact", "privacyPolicyURL": f"{SITE}/privacy", "termsOfServiceURL": f"{SITE}/terms",
                  "defaultPrompt": ["What do you remember about me?", "What did I decide last week, and why?", "Remember that I prefer short answers."], "brandColor": "#5B57F0", "brandColorDark": "#8F8CFF", "composerIcon": "./assets/icon.png", "logo": "./assets/logo.png"},
    "extensions": {"com.openai": {"onboardingSkill": "./skills/get-started/SKILL.md",
    "review": {"test_cases": {"positive": GOOD, "negative": BAD}, "commerce": False, "commerce_description": "This plugin sells nothing and takes no payments."},
    "publication": {"release_notes": "First version: search, read and save memories, find what was said in past chats, open projects, and propose changes that the user approves."}}}}
FILES = {
    "claude/.claude-plugin/plugin.json": CLAUDE,
    "claude/.mcp.json": {"mcpServers": {"recapmemory": {"type": "http", "url": f"{SITE}/mcp"}}},
    "chatgpt/.codex-plugin/plugin.json": CHATGPT,
    "chatgpt/.mcp.json": {"mcpServers": {"recapmemory": {"url": f"{SITE}/mcp", "extensions": {"com.openai": {"auth": {
        "type": "oauth", "authorizationUrl": f"{SITE}/link", "tokenUrl": f"{SITE}/oauth/token", "registrationUrl": f"{SITE}/oauth/register", "client": {"mode": "dcr"}}}}}}},
    "../.claude-plugin/marketplace.json": {"name": "recap-memory", "description": "One memory shared by your AI apps", "owner": ME, "plugins": [{"name": "recap-memory", "source": "./plugins/claude", "description": CLAUDE["description"], "category": "productivity", "homepage": SITE}]},
    "../.agents/plugins/marketplace.json": {"name": "recap-memory", "interface": {"displayName": "Recap Memory"}, "plugins": [{"name": "recap-memory", "source": {"source": "local", "path": "./plugins/chatgpt"}, "policy": {"installation": "AVAILABLE", "authentication": "ON_INSTALL"}, "category": "Productivity"}]},
}

if __name__ == "__main__":
    i = CHATGPT["interface"]
    assert len(i["displayName"]) <= 30 and len(i["shortDescription"]) <= 30 and len(i["longDescription"]) <= 4000 and all(len(p) <= 128 for p in i["defaultPrompt"]) and len(GOOD) == 5 and len(BAD) == 3
    for name, data in FILES.items():
        (HERE / name).write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    out = Path(sys.argv[1] if len(sys.argv) > 1 else HERE / "recap-memory-chatgpt.zip")
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted((HERE / "chatgpt").rglob("*")):
            if f.is_file():
                info = zipfile.ZipInfo(str(f.relative_to(HERE / "chatgpt")), (2026, 1, 1, 0, 0, 0))       # the same files always give the same ZIP
                info.external_attr, info.compress_type = 0o644 << 16, zipfile.ZIP_DEFLATED
                z.writestr(info, f.read_bytes())
    print(out, out.stat().st_size, "bytes")
