# Branches and releases

## Published downloads

[v0.3.1](https://github.com/fa8i/topbar-all-monitors/releases/tag/v0.3.1) and [v0.3.0](https://github.com/fa8i/topbar-all-monitors/releases/tag/v0.3.0) support GNOME Shell 46 through 51. The older downloads below target GNOME Shell 50.

| Git release | Installable ZIP |
| --- | --- |
| [v0.2.5](https://github.com/fa8i/topbar-all-monitors/releases/tag/v0.2.5) | [Download](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.2.5/topbar-all-monitors%40fa8i.github.io.zip) |
| [v0.2.4](https://github.com/fa8i/topbar-all-monitors/releases/tag/v0.2.4) | [Download](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.2.4/topbar-all-monitors%40fa8i.github.io.zip) |
| [v0.2.3](https://github.com/fa8i/topbar-all-monitors/releases/tag/v0.2.3) | [Download](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.2.3/topbar-all-monitors%40fa8i.github.io.zip) |
| [v0.2.2](https://github.com/fa8i/topbar-all-monitors/releases/tag/v0.2.2) | [Download](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.2.2/topbar-all-monitors%40fa8i.github.io.zip) |
| [v0.2.1](https://github.com/fa8i/topbar-all-monitors/releases/tag/v0.2.1) | [Download](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.2.1/topbar-all-monitors%40fa8i.github.io.zip) |
| [v0.2.0](https://github.com/fa8i/topbar-all-monitors/releases/tag/v0.2.0) | [Download](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.2.0/topbar-all-monitors%40fa8i.github.io.zip) |
| [v0.1.0](https://github.com/fa8i/topbar-all-monitors/releases/tag/v0.1.0) | [Download](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.1.0/topbar-all-monitors%40fa8i.github.io.zip) |

[`v0.2.6`](https://github.com/fa8i/topbar-all-monitors/tree/v0.2.6) is a public
source tag for the earlier 50/51 submission, but has no GitHub release asset.

## Branches and tags

Keep compatible Shell versions together on `main`. Each
[GitHub release](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)
uses one tag. Its ZIPs differ only in the
[Shell version list](https://gjs.guide/extensions/overview/anatomy.html#shell-version).

If a future port breaks support for older versions, branch from the last
compatible tag. For example, `gnome-46-51` could carry fixes for those versions.

## Publishing a release

Review both JavaScript files against the [GNOME review rules](https://gjs.guide/extensions/review-guidelines/review-guidelines.html#extensions-must-not-be-ai-generated).
The [maintainer guide](https://gjs.guide/extensions/review-guidelines/best-practices.html#submissions-require-maintainership)
explains when the maintainer can remove the notices by hand.

Run the [tests](testing.md) on the final revision. Tag that commit and attach
the seven ZIPs and `SHA256SUMS` to one release. Link each package in the README
using its GitHub download URL. Keep test logs and screenshots private.

Submit the combined ZIP once to the existing GNOME Extensions listing.
GNOME assigns its own number. Check approval before updating the install link.

## GNOME Extensions history

| Submission | Shell | Status |
| --- | --- | --- |
| [6](https://extensions.gnome.org/review/75595) | 50 | Active |
| [7](https://extensions.gnome.org/review/77976) | 50, 51 | Rejected |
| [8](https://extensions.gnome.org/review/78758) | 50, 51 | Rejected on 2026-11-22 under the AI-generated code guideline |
| [9](https://extensions.gnome.org/review/80221) | 46 through 51 | Submitted for review |
