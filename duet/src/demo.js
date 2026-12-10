// Made-up sample data for looking at DUET's screens without signing in: open the app with
// #demo at the end of its address. Nothing here is real, and nothing is saved anywhere.

const ago = min => new Date(Date.now() - min * 60000).toISOString()

export function demoData() {
  return {
    control: { owner_id: 'demo', paused: false, last_seen_at: ago(300) },
    projects: [
      { id: 'sample-app', name: 'Sample app', status: 'active', objective: 'A made-up project for the demo.',
        current_state: 'Halfway through.', next_actions: ['Write the next screen'], outstanding: ['One open question'],
        completed: ['First screen'], problems: [], decisions: [], sources: [], chatgpt_manager: 'chatgpt-mgr:sample-app',
        claude_engineer: 'claude-eng:sample-app', updated_at: ago(90) },
      { id: 'sample-study', name: 'Sample study plan', status: 'unverified', objective: 'Another made-up project.',
        next_actions: [], outstanding: [], completed: [], problems: [], decisions: [], sources: [], updated_at: ago(2000) },
      { id: 'sample-done', name: 'Sample finished project', status: 'completed', objective: 'Already done.',
        next_actions: [], outstanding: [], completed: ['Everything'], problems: [], decisions: [], sources: [], updated_at: ago(9000) },
    ],
    agents: [
      { id: 'claude-exec', role: 'Executive Claude', setup_state: 'set_up', expected_every_minutes: 240,
        last_checkin_at: ago(40), last_checkin_ok: true,
        schedule: { tz: 'America/Chicago', planned: false, times: ['06:33', '07:17', '08:17', '09:17', '10:17', '10:33', '11:17',
          '12:17', '13:17', '14:17', '14:33', '15:17', '16:17', '17:17', '18:17', '18:33', '19:17', '20:17', '21:17', '22:17', '22:33', '23:17'] } },
      { id: 'chatgpt-exec', role: 'Executive ChatGPT', setup_state: 'not_set_up',
        schedule: { tz: 'America/Chicago', planned: true, times: ['09:00', '13:00', '17:00', '21:00'] } },
    ],
    messages: [
      { id: 'demo-1', created_at: ago(1500), sender: 'vivian', recipient: 'all', body: 'Morning! What should we work on first?', status: 'done', priority: 'normal' },
      { id: 'demo-2', created_at: ago(1440), sender: 'claude-exec', recipient: 'all', body: 'I suggest the sample app, since its next screen is half written.', status: 'new', priority: 'normal' },
      { id: 'demo-3', created_at: ago(1380), sender: 'chatgpt-exec', recipient: 'all',
        body: 'Agreed. I can review the screen once it is up. This is a longer sample message, so the demo shows how a long reply looks in the chat. '.repeat(5),
        status: 'new', priority: 'normal' },
      { id: 'demo-4', created_at: ago(12), sender: 'vivian', recipient: 'all', body: 'Sounds good, go ahead.', status: 'new', priority: 'normal' },
    ],
    assignments: [{ id: 'a1', project_id: 'sample-app', title: 'Build the next screen', status: 'active', assigned_by: 'chatgpt-exec',
      assignee: 'claude-exec', updated_at: ago(60) }],
    items: [],
    decisions: [{ id: 'd1', question: 'Use the blue or the green theme for the sample app?', status: 'pending',
      options: ['Blue', 'Green'], created_at: ago(30), asked_by: 'chatgpt-exec' }],
    briefings: [{ id: 'b1', author: 'claude-exec', created_at: ago(200), body: 'Sample briefing. Two projects moved today. Nothing is blocked.' }],
    checkins: [],
    events: [
      { id: 1, actor: 'claude-exec', kind: 'message', summary: 'replied in the chat', created_at: ago(1440) },
      { id: 2, actor: 'chatgpt-exec', kind: 'decision', summary: 'asked which theme to use', created_at: ago(30) },
    ],
  }
}
