# Daymark development workflow

## Scope and quality

- Complete the full request, including related behavior, edge cases, tests and
  documentation. Let the requested outcome determine the size of the change.
- Keep related changes together when they need to work as a whole. Split work
  into review batches only when that improves review or verification. Never
  defer requested work just to keep a diff small.
- Prioritize a simple, readable and reliable calendar and task tracker. Avoid
  unrelated features and refactoring.
- Protect existing planner data and preserve backward compatibility. Use
  isolated temporary profiles for testing. Never test against a live planner.

## 1. Development and review preparation

- Create or continue the appropriate feature branch. Record the actual
  starting commit and the review baseline before editing. A feature may build
  on another feature branch, so do not assume the baseline is `main`.
- Implement and verify the requested behavior. Add regression tests for fixes
  and meaningful new behavior. Run relevant tests, expanding coverage for
  changes that affect multiple parts of the app. Visually inspect UI changes.
- Commit locally using Conventional Commits. Preserve unrelated work.
- Unless explicitly requested, stop at review preparation. Do not push, open
  or update pull requests, build installers or upload releases at this stage.

## Review artifacts

- Keep generated review files outside the Git repository. Never commit review
  diffs, source archives, screenshots from review runs or installers.
- Prepare a focused unified diff from the recorded review baseline to the
  reviewed commit. Include enough context to evaluate dependencies and
  interactions. Provide a complete diff separately when useful.
- Record both commit IDs, the scope of each diff, test results and anything
  unverified. For UI work, include up to three representative screenshots in
  the review handoff. Provide a full source ZIP only when needed or requested.
- Keep summaries concise. Give the reviewer the relevant changes and context
  without repeatedly sending unchanged material.

## 2. Review corrections

- Independently verify external review findings. Fix confirmed issues and add
  appropriate regression tests. Briefly explain findings that are incorrect
  or could not be verified.
- Commit corrections separately. Preserve previously reviewed commits.
- For each follow-up, generate an incremental diff from the last commit
  actually sent for review to the new commit. Identify both commits and any
  remaining limitations. Avoid rebuilding installers during review rounds.

## 3. Release and testing

Begin this stage only when the user explicitly requests finalization. A
positive review alone does not authorize a release.

- Run the complete regression suite. Resolve failures before packaging.
- Push the feature branch and create or update the pull request against the
  intended base branch.
- Build the unsigned Windows development installer and test the packaged app
  with isolated profiles. Verify the build matches the reviewed source.
- Prepare release notes and SHA-256 checksums. Upload verified artifacts to
  an unpublished GitHub draft release, verify the uploads and provide links.
- Get explicit approval before merging or publishing publicly. Do not add
  automatic updates, paid signing services or credentials to the project.
