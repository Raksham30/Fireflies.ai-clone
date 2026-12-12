PEOPLE = [
    "Raksham Sharma",
    "Maya Chen",
    "Alex Morgan",
    "Priya Kapoor",
    "Sam Rivera",
    "Jordan Lee",
    "Nina Patel",
    "Ben Foster",
]
# Each short conversation is a complete recording. The player estimates reading time.
SAMPLES = [
    (
        "Product Team Weekly Sync",
        "Product",
        "Meet",
        [1, 2, 3, 0, 4],
        "Onboarding experiment|Rollout decision|Launch checks",
        "The team agreed to roll out the shorter onboarding flow to 25% of new workspaces on Monday. Activation rose from 54% to 63% in the pilot. The team will monitor invitations and keep enterprise accounts on the existing flow.",
        """Let's start with the onboarding pilot. We wanted people to reach their first shared project before asking them to configure the entire workspace. How did the shorter flow perform?
We had eight hundred signups across both groups. Activation reached sixty-three percent in the new flow, up from fifty-four in the control. Most of the lift came from small teams.
That's encouraging. What happened to invitations when we moved the invite step out of setup? I don't want activation to hide a drop in collaboration.
Invitations were flat after seven days. We did see a dip on day one, but the reminder inside the empty project brought people back.
I'd be comfortable expanding to a quarter of new workspaces on Monday. Can we keep enterprise accounts out until their provisioning review is complete?
Yes. The rollout flag already has an enterprise exclusion. I'll double-check that against the billing plan before we change the percentage.
I'll add a day-one invite chart next to the seven-day conversion trend. If either moves by five points we'll get an alert.
Support also needs a screenshot of the reminder. Two people asked where to add teammates during the pilot and the help article still shows the old wizard.
I'll send the screenshot and update the help article by Friday. We should give support a direct link to the invite dialog too.
Great. Monday at twenty-five percent, small teams only. Let's review the dashboard together on Wednesday before we go any further.""",
        [
            "Maya · Verify the enterprise exclusion before launch",
            "Alex · Add invitation trends and alerts to the dashboard",
            "Raksham · Update the help article by Friday",
        ],
    ),
    (
        "Design Review – Mobile App",
        "Design",
        "Zoom",
        [3, 1, 6, 0],
        "Search placement|Accessibility|Next prototype",
        "Search stays in the bottom bar. The next prototype will include larger touch targets and a labeled empty state.",
        """Three testers missed search when we put it in the overflow menu. Can we move it back to the bottom bar?
Yes, if we move settings under the avatar. That gives us four primary destinations and leaves enough space for labels.
I tried that on a smaller phone. The text fit, but the clear button was hard to tap with one hand.
Let's expand the touch target and add a screen reader label. We should also explain what happens when no results match.
I'll update the prototype with both changes and send a build tomorrow.
I'll book another round with the three testers. We can compare time to first search against the original design.""",
        [
            "Priya · Update the mobile prototype",
            "Maya · Schedule a follow-up usability test",
        ],
    ),
    (
        "Engineering Standup",
        "Engineering",
        "Teams",
        [2, 7, 0, 5, 1, 3],
        "Queue health|Retry policy|Release",
        "Duplicate retries caused the import backlog. The team will canary a fix before enabling bulk imports again.",
        """The import queue is back to normal. Yesterday one slow request triggered duplicate retries and the workers kept picking up the same file.
I checked the logs. Every duplicate has the same job identifier, so we can reuse it as an idempotency key.
I'll add a regression test for two workers claiming a single job. Do we have a safe way to simulate a timeout?
Yes, the staging fixture can delay acknowledgements. I'll enable it for your test run after lunch.
Can we leave bulk imports paused until the canary finishes? Support can handle individual files for now.
Agreed. Let's check the duplicate count after an hour and reopen bulk imports if it stays at zero.""",
        [
            "Raksham · Test simultaneous worker claims",
            "Jordan · Enable delayed acknowledgements",
        ],
    ),
    (
        "Acme Corp · Discovery Call",
        "Sales",
        "Meet",
        [4, 6, 0],
        "Reporting needs|Pilot scope|Follow-up",
        "Acme wants weekly regional reports. The pilot will cover two regions using anonymized orders.",
        """What takes the most time when you put together the weekly report for your regional leads?
We export orders individually and merge them by hand. Returns are especially tricky because they arrive in a different file.
We can join those files on the order number. Could we start with two regions so we can validate the totals together?
That works. Let's include a region with international returns so we test the currency conversion as well.
I'll send anonymized orders and returns for both regions on Thursday. We can check the results against last week's totals.
I'll prepare a sample report and invite both regional leads to a walkthrough next week.""",
        ["Nina · Send anonymized files", "Raksham · Prepare a sample regional report"],
    ),
    (
        "Sprint Planning & Priorities",
        "Product",
        "Zoom",
        [0, 2, 1, 5],
        "Capacity|Scope|Handoff",
        "The sprint will focus on offline drafts and recovery. Formatting shortcuts move to the next sprint.",
        """We have two fewer engineering days this sprint. Can we still deliver offline drafts without sacrificing recovery testing?
The storage layer is ready. The main uncertainty is what happens when someone edits the same draft on another device.
Let's keep both versions and show a comparison after reconnecting. Formatting shortcuts can wait until next sprint.
I'll write acceptance criteria for conflicts, including what happens if a user closes the browser during a merge.
I'll take the recovery tests. We should also cover private browsing where persistent storage might be unavailable.
That fits our capacity. Let's review the conflict screen on Tuesday and leave the last day for testing.""",
        [
            "Jordan · Document draft conflict cases",
            "Raksham · Cover recovery in private browsing",
        ],
    ),
    (
        "Website Redesign Kickoff",
        "Design",
        "Meet",
        [6, 3, 4],
        "Visitor research|Homepage|Content review",
        "The new homepage will lead with a product walkthrough and a customer example. The team will test two headlines.",
        """Visitors understand the pricing table, but they still ask what the product looks like. What can we show above the fold?
We could start with a short walkthrough using a real project. A static first frame would keep the page light on mobile.
Sales has a customer example about planning a launch. I'll check whether we have permission to use their company name.
Great. Let's use an anonymous version for the first prototype and keep the call to action visible throughout.
I'll draft two headline options and test them with the walkthrough on a narrow screen.
Let's regroup on Friday with the prototype and the customer's response. Then we can lock the copy.""",
        [
            "Sam · Confirm permission for the case study",
            "Priya · Test two headlines on mobile",
        ],
    ),
    (
        "API Performance Review",
        "Engineering",
        "Teams",
        [7, 2, 5, 0],
        "Latency|Query plan|Verification",
        "A missing index slowed account lookups. The team will benchmark a composite index on a staging copy.",
        """Our slowest account lookups now take almost a second. The average looks healthy but large workspaces are waiting much longer.
The query plan shows a scan across every archived project. We filter by workspace first and then by status.
A composite index should help. We need to measure write overhead too because every import touches this table.
I'll capture a baseline with the largest staging workspace. Can we replay the same batch after building the index?
Yes, I'll save the fixture and run both versions against the same database snapshot.
Let's compare the slowest five percent of requests and the total import time before we approve the migration.""",
        ["Raksham · Measure baseline latency", "Ben · Benchmark the composite index"],
    ),
    (
        "Customer Success Check-in",
        "Sales",
        "Zoom",
        [5, 4, 6],
        "Renewals|Training|Next steps",
        "Customers requested shorter reporting tutorials. Two live sessions will replace the long onboarding webinar.",
        """We have four renewals coming up. The most common request from those accounts is help customizing reports.
The current webinar spends forty minutes on setup before it covers reporting. Most of these teams have already finished setup.
Let's split it into a beginner session and a reporting clinic. People can join the part they actually need.
I'll invite the account owners and ask them to bring a report they want to build.
I'll record a short example for anyone who can't attend. Can we collect questions ahead of time?
Yes, I'll add a question field to the registration form and share the results before the clinic.""",
        [
            "Jordan · Invite account owners",
            "Nina · Collect questions in the registration form",
        ],
    ),
]
