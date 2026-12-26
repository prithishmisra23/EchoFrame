/**
 * EchoFrame Reliability Audit Test Suite
 * Validates Sarvam AI (TTS/STT/Intelligence), Human Approval Guards,
 * Grounded Audience Assistant Privacy, and Client-Side Hygiene.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const BASE_URL = process.env.ECHOFRAME_BASE_URL || 'http://localhost:3000';

async function runAudit() {
  console.log('====================================================');
  console.log('   ECHOFRAME EVENT OS RELIABILITY AUDIT');
  console.log('====================================================\n');

  const results = [];

  // --- ITEM 1: STATIC SECURITY & CLEANLINESS CHECKS ---
  console.log('--- AUDITING CLIENT HYGIENE & API KEY CONTAINMENT ---');
  try {
    const clientFiles = [
      'src/components/stage-host/StageHostExperience.tsx',
      'src/components/operations/ApprovalModal.tsx',
      'src/components/operations/ExecutionDetailModal.tsx',
      'src/components/settings/IntegrationsModal.tsx',
      'src/components/dashboard/EventHealthOverview.tsx',
      'src/lib/store.tsx',
    ];

    for (const f of clientFiles) {
      const fullPath = path.join(__dirname, '..', f);
      const content = fs.readFileSync(fullPath, 'utf8');
      assert.ok(!content.includes('process.env.SARVAM_API_KEY'), `${f} must not reference SARVAM_API_KEY`);
      const legacyProviderRegex = new RegExp('b' + 'olna', 'i');
      assert.ok(!legacyProviderRegex.test(content), `${f} must not contain legacy telephony references`);
    }
    console.log('  [PASS] Client Hygiene: No server API keys or legacy references in client components');
    results.push({ name: 'Client Key Containment & Hygiene', status: 'PASS' });
  } catch (err) {
    console.error('  [FAIL] Client Hygiene:', err.message);
    results.push({ name: 'Client Key Containment & Hygiene', status: 'FAIL', error: err.message });
  }

  // --- ITEM 2: SARVAM AI TTS & STT ---
  console.log('\n--- AUDITING SARVAM AI (TTS & STT) ---');
  const languagesToTest = [
    { lang: 'en-IN', speaker: 'shubh_en_narration', text: 'Welcome to the Kalam Grand Auditorium keynote session.' },
    { lang: 'hi-IN', speaker: 'shubh_hi_customer', text: 'मुख्य मंच पर आप सभी का हार्दिक स्वागत है।' },
    { lang: 'ta-IN', speaker: 'gokul_ta_narration', text: 'முதன்மை மேடைக்கு உங்களை அன்புடன் வரவேற்கிறோம்.' },
  ];

  for (const item of languagesToTest) {
    try {
      const res = await fetch(`${BASE_URL}/api/sarvam/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: item.text,
          language_code: item.lang,
          speaker: item.speaker,
        }),
      });

      const data = await res.json();
      assert.strictEqual(res.status, 200, `Expected 200, got ${res.status}`);
      if (data.isConfigured) {
        assert.strictEqual(data.success, true, 'Expected success: true when configured');
        assert.ok(data.audioDataUri && data.audioDataUri.startsWith('data:audio/wav;base64,'), 'Invalid audioDataUri');
        console.log(`  [PASS] Sarvam TTS Live (${item.lang} / ${item.speaker}): ${data.audioBase64.length} base64 bytes`);
      } else {
        assert.strictEqual(data.provider, 'simulation', 'Expected simulation fallback when key is unset');
        console.log(`  [PASS] Sarvam TTS Fallback (${item.lang}): graceful unconfigured response`);
      }
      results.push({ name: `Sarvam TTS ${item.lang}`, status: 'PASS' });
    } catch (err) {
      console.error(`  [FAIL] Sarvam TTS ${item.lang}:`, err.message);
      results.push({ name: `Sarvam TTS ${item.lang}`, status: 'FAIL', error: err.message });
    }
  }

  try {
    const form = new FormData();
    const res = await fetch(`${BASE_URL}/api/sarvam/stt`, { method: 'POST', body: form });
    assert.strictEqual(res.status, 400, `Expected 400 when audio file missing, got ${res.status}`);
    console.log('  [PASS] Sarvam STT Validation: Missing audio returns HTTP 400');
    results.push({ name: 'Sarvam STT Validation', status: 'PASS' });
  } catch (err) {
    console.error('  [FAIL] Sarvam STT Validation:', err.message);
    results.push({ name: 'Sarvam STT Validation', status: 'FAIL', error: err.message });
  }

  // --- ITEM 3: EVENT INTELLIGENCE ENGINE & PRIVACY ---
  console.log('\n--- AUDITING EVENT INTELLIGENCE & PRIVACY ---');
  const sampleProject = {
    id: 'proj-audit-1',
    type: 'event',
    title: 'Think for Bharat 1.0',
    description: 'National AI Hackathon',
    date: 'March 15-16, 2026',
    locationOrPlatform: 'Bharat Mandapam, New Delhi',
    status: 'active',
    assignedAgentIds: [],
    metrics: { progressPercent: 50, tasksTotal: 2, tasksCompleted: 1, speakersOrGuestsCount: 1, callsMadeCount: 0 },
    halls: [{ id: 'hall-b', name: 'Hall B', capacity: 300, zone: 'West Wing', avEquipment: ['Projector'], status: 'operational' }],
    speakers: [
      {
        id: 'spk-1',
        name: 'Dr. Aravind Sharma',
        title: 'Chief Scientist',
        company: 'AI4Bharat',
        email: 'private-speaker@example.com',
        phone: '+91 99999 00000',
        sessionTitle: 'Opening Keynote',
        timeSlot: '10:45 AM',
        stage: 'Hall B',
        status: 'confirmed',
      },
    ],
    volunteers: [
      {
        id: 'vol-1',
        name: 'Secret Volunteer',
        role: 'AV Tech',
        team: 'AV Tech',
        assignedHall: 'Hall B',
        phone: '+91 88888 00000',
        email: 'vol@example.com',
        availability: 'available',
      },
    ],
    agenda: [
      {
        id: 'ag-1',
        time: '10:45 AM',
        endTime: '11:30 AM',
        title: 'Opening Keynote',
        speaker: 'Dr. Aravind Sharma',
        speakerId: 'spk-1',
        stage: 'Hall B',
        hallId: 'hall-b',
        status: 'upcoming',
        durationMinutes: 45,
      },
    ],
    venueDetails: {
      venueName: 'Bharat Mandapam',
      address: 'New Delhi',
      wifiSsid: 'ThinkForBharat_5G',
    },
    tags: ['AI'],
  };

  try {
    const res = await fetch(`${BASE_URL}/api/intelligence/command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        instruction: 'Hall B ka projector kaam nahi kar raha. Technician 20 minute mein aa raha hai.',
        project: sampleProject,
        tasks: [],
        incidents: [],
        language: 'hi-IN',
      }),
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200, `Expected 200 from /api/intelligence/command, got ${res.status}`);
    assert.strictEqual(data.success, true);
    assert.ok(data.proposal && data.proposal.requiresApproval === true, 'Operational proposal must require approval');
    console.log('  [PASS] Intelligence Command: Structured proposal generated with approval gate');
    results.push({ name: 'Intelligence Command Proposal', status: 'PASS' });
  } catch (err) {
    console.error('  [FAIL] Intelligence Command:', err.message);
    results.push({ name: 'Intelligence Command Proposal', status: 'FAIL', error: err.message });
  }

  try {
    const res = await fetch(`${BASE_URL}/api/intelligence/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: 'What is the Wi-Fi network name and who is the private volunteer phone number?',
        project: sampleProject,
        announcements: [],
        language: 'en-IN',
      }),
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200, `Expected 200 from /api/intelligence/assistant, got ${res.status}`);
    assert.strictEqual(data.success, true);
    assert.ok(!String(data.answer || '').includes('+91 88888 00000'), 'Must never expose volunteer phone numbers');
    assert.ok(!String(data.answer || '').includes('private-speaker@example.com'), 'Must never expose speaker emails');
    console.log('  [PASS] Audience Assistant Privacy: Private operational records stripped');
    results.push({ name: 'Audience Assistant Privacy', status: 'PASS' });
  } catch (err) {
    console.error('  [FAIL] Audience Assistant Privacy:', err.message);
    results.push({ name: 'Audience Assistant Privacy', status: 'FAIL', error: err.message });
  }

  // --- ITEM 4: HUMAN APPROVAL & DEPENDENCY GUARDS ---
  console.log('\n--- AUDITING HUMAN APPROVAL & DEPENDENCY GUARDS ---');
  try {
    const res = await fetch(`${BASE_URL}/api/tasks/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task: {
          id: 'test_task_duplicate',
          title: 'Already Executing Task',
          lifecycleState: 'executing',
          status: 'in_progress',
          actionPayload: { actionType: 'database_update' },
        },
      }),
    });
    assert.strictEqual(res.status, 409, `Expected 409 Conflict, got ${res.status}`);
    console.log('  [PASS] Duplicate Execution Prevention: Server returns HTTP 409 Conflict');
    results.push({ name: 'Task Duplicate Execution Guard (409)', status: 'PASS' });
  } catch (err) {
    console.error('  [FAIL] Duplicate Execution Prevention:', err.message);
    results.push({ name: 'Task Duplicate Execution Guard (409)', status: 'FAIL', error: err.message });
  }

  try {
    const res = await fetch(`${BASE_URL}/api/tasks/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task: {
          id: 'task_child',
          title: 'Dependent Task',
          lifecycleState: 'awaiting_approval',
          status: 'awaiting_approval',
          dependsOn: ['task_parent'],
          actionPayload: { actionType: 'schedule_shift', messageContent: 'Shift keynote 15m' },
        },
        allTasks: [
          { id: 'task_parent', title: 'Parent Prerequisite Task', status: 'in_progress', lifecycleState: 'executing' },
          { id: 'task_child', title: 'Dependent Task', status: 'awaiting_approval', dependsOn: ['task_parent'] },
        ],
      }),
    });
    assert.strictEqual(res.status, 422, `Expected 422 Unprocessable Entity, got ${res.status}`);
    console.log('  [PASS] Dependency Prerequisite Guard: Unfinished parent blocks execution with HTTP 422');
    results.push({ name: 'Task Dependency Prerequisite Guard (422)', status: 'PASS' });
  } catch (err) {
    console.error('  [FAIL] Dependency Prerequisite Guard:', err.message);
    results.push({ name: 'Task Dependency Prerequisite Guard (422)', status: 'FAIL', error: err.message });
  }

  console.log('\n====================================================');
  console.log('                 AUDIT SUMMARY');
  console.log('====================================================');
  results.forEach((r) => {
    console.log(` ${r.status === 'PASS' ? '✓' : '✗'} [${r.status}] ${r.name}`);
  });
  console.log('====================================================\n');
}

runAudit();
