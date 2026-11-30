# SkillEvaluator custom environment for the CoalTipple eval set (UMB4-126, 30a F-2).
# The runner stages a case's `files` under /workspace/input/, where the skill's config read order never looks. The K2 case needs the project
# config in the agent's working directory, so it is written here, at /workspace/.claude/coal/coaltipple.json, and the last WORKDIR is /workspace.
# Base and packages are the runner's own auto image (python:3.12-slim; bash curl git jq procps ripgrep), so nothing the agent setup needs is missing.
FROM python:3.12-slim

RUN apt-get -o Acquire::Retries=3 update && \
    apt-get -o Acquire::Retries=3 install -y --no-install-recommends bash curl git jq procps ripgrep && \
    rm -rf /var/lib/apt/lists/*

RUN mkdir -p /workspace/.claude/coal /workspace/skills /workspace/input /workspace/output /logs/verifier /logs/agent
RUN printf '%s' '{"enableRouting":false}' > /workspace/.claude/coal/coaltipple.json

WORKDIR /workspace
