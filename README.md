# Fototakt

Schedule photo posts for up to five Instagram accounts from desktop Chrome. Each account has its own queue, captions and posting interval. Fototakt stores your plans and prepared photos in your Chrome profile and runs while Chrome is open.

> [!NOTE]
> **Fototakt is exclusively for single-photo feed posts.** Support for videos, Reels, Stories, carousels or any other Instagram content type will not be added.

> [!WARNING]
> **You use Fototakt entirely at your own risk.** You are solely responsible for how you use the extension and for complying with the [Instagram Terms of Use](https://help.instagram.com/581066165581870/). Only use Fototakt if you have permission to automate access to Instagram.
>
> Violating Instagram’s terms may result in account restrictions, temporary suspensions or permanent bans. To the fullest extent permitted by applicable law, Fototakt’s developers and contributors accept no liability for these or any other consequences of your use of the extension.

**[Download the latest release](https://github.com/braunglasrakete/fototakt/releases/latest)** · [Installation](#installation) · [Scheduling](#scheduling) · [Troubleshooting](#troubleshooting) · [License](#license)

![English Fototakt planner showing a two-day schedule and a six-hour schedule for separate demo accounts](docs/planner.png)

*The screenshots use fictional account names and sample images. The left schedule is paused for editing. The right schedule is active.*

This independent extension interacts with the Instagram website. Changes to the website, login requirements or account restrictions can interrupt posting.

## Installation

1. Download **Fototakt-1.3.4.zip** from the [release assets](https://github.com/braunglasrakete/fototakt/releases/tag/v1.3.4). Extract the archive to a permanent location.
2. Open `chrome://extensions` in desktop Chrome 120 or later and enable **Developer mode**.
3. Choose **Load unpacked** and select the **Fototakt** folder containing `manifest.json`.
4. Sign in at [www.instagram.com](https://www.instagram.com/) in the same Chrome profile. Set Instagram to English or German.
5. Click the extension icon to open the planner. Read the one-time warning and click **I understand**. The acknowledgment is stored locally for this Chrome profile. Choose your account count and interface language.

**Updating an existing installation**  
Close the planner tabs. Replace the extension files inside the existing Fototakt folder, including the entire `_locales` directory. Click **Reload** in `chrome://extensions`. Keep the same Chrome profile and folder path. Removing the extension can erase the local queues and schedules.

## Create your first queue

1. Enter your Instagram username, with or without the leading @. Choose the first date, time and repeat interval. Click **Save schedule**.
2. Click **Add photos** and choose JPEG, PNG or WebP files. Use the arrows to change the order. Optional captions are saved with each image. Wait for **Saved** before closing the page.
3. Run **Test run** with a photo you are comfortable sending to Instagram. The test stops before sharing, but Instagram can receive the image and caption during the test.
4. Check the result in the planner. Click **Activate** when ready. An overdue photo may be posted immediately.

![Two photo queues with optional captions, move arrows, selection checkboxes and a bulk removal button](docs/queue.png)

Pause a schedule before editing its queue. Select individual photos or use **Select all**, then **Remove** to delete the selected local copies. Your original files and existing Instagram posts are unaffected. Reducing the account count pauses and hides the last accounts. Increase it again to recover their queues and reactivate them when ready.

## Scheduling

| Setting | Behavior |
| --- | --- |
| 1–24 hours | Counts elapsed hours from the confirmed post. |
| 1–24 days or weeks | Uses your selected local time on the next scheduled calendar date. |
| Computer asleep or Chrome closed | The next check catches up with one overdue photo per account. |
| Multiple accounts due | Fototakt processes them one at a time in the shared browser session. |
| Empty queue | Posting stops until you add more photos. |

Chrome checks for due items on startup and roughly once a minute while running. The planner and Instagram tabs can stay closed. A sleeping computer or a delayed browser alarm can postpone a post. Around daylight saving changes, a 24-hour interval can differ from one calendar day.

### Account switching

Fototakt opens Instagram in a background tab and checks the active profile. It uses **More → Switch accounts** to select the scheduled username. If Instagram requires a new login, the extension can submit a matching Chrome-autofilled login. It does not read password values. You might need to choose the saved login or complete a security check yourself. The account switch has a two-minute time limit.

Enable **Stay logged in on this browser** only on a private device. This allows Fototakt to accept recognized login-saving prompts on Instagram. Instagram controls session expiry. Switching accounts can affect your other Instagram tabs, so avoid switching manually while a job is running.

### Photo handling and privacy

Photos are converted locally to 1080-pixel-wide JPEGs. Fototakt preserves the whole picture and adds white padding where needed. Enable the square option before adding photos for a 1080 × 1080 output. Changing the option later affects newly added photos.

Prepared JPEGs, previews, captions and plans are stored in IndexedDB in the Chrome profile. The original source drive can be disconnected after import. A confirmed post removes its queued copy. The planner keeps the most recent 30 publication records per account. Keep backups of your originals.

| Permission | Purpose |
| --- | --- |
| `alarms` | Check schedules in the background. |
| `scripting` and `https://www.instagram.com/*` | Operate the Instagram editor, check the selected profile and enter the caption. |
| `unlimitedStorage` | Store local photo queues, subject to available disk space. |

## Troubleshooting

- **Collapsed Instagram sidebar** — Fototakt looks for the Post icon and labels revealed on hover. If the tab comes to the front, hover over the sidebar and click **Post** if needed. Leave the file picker closed. Fototakt waits about a minute for the upload dialog and handles the photo itself.
- **Page reloaded during an account switch** — Fototakt retries interrupted setup up to three times and rechecks the target profile. It never retries the Share action automatically. If a previous error paused the schedule, run a test and reactivate it after a successful result.

- **Login or profile check failed** — Complete the login in Chrome, check the username and run another test. A paused schedule must be reactivated.
- **Caption could not be verified** — Check the text and retry. Fototakt stops before sharing if it cannot verify a requested caption.
- **Publication uncertain** — Check the Instagram profile before trying again. Choose **Already posted** to advance the queue or **Not posted** to keep the photo. This helps avoid duplicate posts.
- **Crop controls missing** — Enable square mode and reimport the affected photos.

## Development and tests

The unpacked extension lives in [Fototakt](Fototakt/). No build step is required. With Node.js 24, run the following commands from the repository root.

```sh
node test.mjs
node ui-test.mjs
node english-run.mjs
```

The tests use simulated Chrome APIs, storage and Instagram dialogs. They exercise scheduling, account changes, captions, queue editing and failure recovery without publishing real posts. They cannot establish compatibility with every live Instagram layout.

The [release workflow](.github/workflows/release.yml) runs the tests, captures the planner in Chrome with isolated sample data and packages the extension. The [screenshot script](scripts/screenshots.mjs) uses Playwright Core and Google Chrome.

## License

[PolyForm Noncommercial License 1.0.0](LICENSE.md) · [Official license text](https://polyformproject.org/licenses/noncommercial/1.0.0/)
