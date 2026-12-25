export const supportEmail = 'dhushyandhneduncheziyan4896@gmail.com';
export const effectiveDate = '25 December 2026';
type Policy = { title: string; intro: string; sections: [string, string][] };
export const privacy: Policy = {
  title: 'Privacy policy',
  intro: 'You can keep a scorecard on this device without creating an account.',
  sections: [
    [
      'Who operates PitchMate',
      'PitchMate is a cricket scoring service. For privacy questions, corrections or deletion requests, email ' +
        supportEmail +
        '.',
    ],
    [
      'On your device',
      'We store team lists, local player profiles, scorecards, tournament drafts, pending deliveries and preferences on this device. Signing out leaves local records here. Anyone with access to your unlocked device may see them. Clearing storage can permanently remove unsynced records.',
    ],
    [
      'When you sign in',
      'Google and Supabase handle authentication. PitchMate uses your account ID, email, display name and available profile photo to identify your account. Your cricket profile, club memberships and verified results support team play and career statistics.',
    ],
    [
      'Sharing and backups',
      'Shared matches and registered squads send data to our API and Supabase. Enabling backup also sends local cricket records to your account. Other participants can see roster names and match details. Public tournament pages and shared posters can expose names, scores and statistics to anyone with the link. Get permission before publishing player details.',
    ],
    [
      'Device permissions',
      'The camera reads invitation codes. Saving or sharing a scorecard may use your photo library or another app. You can manage permissions in device settings.',
    ],
    [
      'Service providers and diagnostics',
      'Our API host Render and database provider Supabase process requests to operate the service. Server diagnostics include route, response status and timing. When crash reporting is configured, Sentry receives technical details such as application version, platform and crash stack frames to diagnose failures. Support email includes only what you choose to send.',
    ],
    [
      'Retention and your choices',
      'Local records remain until removed from your device. Online records remain while your account is active unless removed earlier. You can edit your profile, pause backups or request deletion. Pausing backup does not delete cloud copies. We review requests to verify ownership and protect other participants’ scorecards.',
    ],
    [
      'Account deletion',
      'After review we delete your login, private profile and associated backups. Shared results, awards and announcements may remain for other participants. We remove account links and review identifying text and team ownership separately. Email us if a shared record needs correction. Use Settings → Delete account or email ' +
        supportEmail +
        ' from your linked address.',
    ],
  ],
};
export const terms: Policy = {
  title: 'Terms & conditions',
  intro: 'Agree on the rules before the toss. Review the score together before confirming a result.',
  sections: [
    [
      'Using the service',
      'Use your own account and only enter information you have permission to use. If you need a parent or guardian’s permission, obtain it before using the service. Keep invitation codes and sign-in details private.',
    ],
    [
      'Teams and tournaments',
      'Organisers manage entries, fixtures, sanctions and tournament rules. Only assigned scorers may enter shared deliveries. Captain and wicketkeeper labels do not grant scoring access. Resolve sporting disputes with your organiser.',
    ],
    [
      'Scores and corrections',
      'Review line-ups, overs, results and tie-break decisions. PitchMate calculates statistics from the recorded deliveries. Incorrect entries can affect standings, awards and career records. Report discrepancies before confirming the scorecard.',
    ],
    [
      'Respect other players',
      'Do not impersonate players, publish private details without permission, harass others, manipulate scores, bypass permissions or interfere with the service. Report harmful content with a match or tournament reference.',
    ],
    [
      'Availability and backups',
      'Local scoring works offline. Shared play needs connectivity. Check pending deliveries before trying again, and save important results before changing devices. Updates, outages and network errors can interrupt service.',
    ],
    [
      'Ending use and changes',
      'You can stop using PitchMate or request account deletion at any time. We may restrict misuse or update these terms as features change. Nothing here limits rights you have under applicable law. Questions or disputes can be sent to ' +
        supportEmail +
        '.',
    ],
  ],
};
export const deletion: Policy = {
  title: 'Delete your PitchMate account',
  intro: 'You can request deletion even if you no longer have the app installed.',
  sections: [
    [
      'From the app',
      'Open Settings → Delete account. Check the signed-in address and confirm your request. Keep the reference number to follow up.',
    ],
    [
      'Without the app',
      'Email ' +
        supportEmail +
        ' from the address linked to PitchMate with the subject “Delete my PitchMate account”. If you lost access, explain that in the email. We verify ownership before removal. Never send a password, one-time code or database file.',
    ],
    [
      'What gets removed',
      'After review we permanently remove the login, private cricket profile, memberships, follows and cloud backups. Shared records may require an ownership transfer and identifying details may need separate review. Other participants can retain match results, awards and announcements.',
    ],
    [
      'What stays on your phone',
      'Online deletion does not clear local records or copies shared with other people. Save anything you want to keep before clearing device storage.',
    ],
  ],
};
