# SkillEvaluator custom environment for the CoalTipple eval set (UMB4-126, 30a F-2).
# The runner stages a case's `files` under /workspace/input/, where the skill's config read order never looks. The K2 case needs the project
# config in the agent's working directory, so it is written here, at /workspace/.claude/coal/coaltipple.json, and the last WORKDIR is /workspace.
# Base and packages are the runner's own auto image (python:3.12-slim; bash curl git jq procps ripgrep), so nothing the agent setup needs is missing.
# The base is pinned by the image index digest read at the registry on 2026-11-30 (house pinning rule, Scorecard PinnedDependencies). The runner's preserve mode keeps this FROM; its rebase mode replaces it with the shared base.
FROM python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016

RUN apt-get -o Acquire::Retries=3 update && \
    apt-get -o Acquire::Retries=3 install -y --no-install-recommends bash curl git jq procps ripgrep && \
    rm -rf /var/lib/apt/lists/*

RUN mkdir -p /workspace/.claude/coal /workspace/skills /workspace/input /workspace/output /logs/verifier /logs/agent
RUN printf '%s' '{"enableRouting":false}' > /workspace/.claude/coal/coaltipple.json

WORKDIR /workspace
