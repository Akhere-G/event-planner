#!/bin/sh

message_file="$1"
message=$(sed -e '/^# -* >8 -*$/,$d' -e '/^#/d' "$message_file")
subject=$(printf '%s\n' "$message" | sed -n '/[^[:space:]]/{p;q;}')

conventional='^(build|chore|ci|docs|feat|fix|perf|refactor|revert|style|test)(\([a-z0-9][a-z0-9-]*\))?!?: [^[:space:]]'
git_generated='^(Merge |Revert "|(fixup|squash|amend)! )'

if ! printf '%s\n' "$subject" | grep -Eq "$conventional|$git_generated"; then
  echo "Commit subject must be a Conventional Commit with a lowercase scope, e.g."
  echo "  feat(trips): add the trip timeline"
  echo "Got: $subject"
  exit 1
fi

coding_agents='claude|anthropic|chatgpt|codex|copilot|cursor|devin|aider|an assistant'
ai_names="$coding_agents|openai|gpt|gemini|llm|ai|assistant"
attribution="co-authored-by:.*\\b($ai_names)\\b"
attribution="$attribution|\\b(generated|written|created|authored|assisted) (with|by|using|via) .*\\b($coding_agents)\\b"
attribution="$attribution|noreply@anthropic\\.com|claude\\.(ai|com)/"
attribution="$attribution|🤖"

if printf '%s\n' "$message" | grep -Eiq "$attribution"; then
  echo "Commit message credits an AI tool. Remove the attribution line:"
  printf '%s\n' "$message" | grep -Ei "$attribution"
  exit 1
fi
