import type { Session } from './session.service';

/** A real run from the Adaption API (8 rows scored D to B), kept so the app can show a finished result at any time. */
export const EXAMPLE_ID = '604b643e-ec39-413b-b7f6-14a98105d8fc';

export const EXAMPLE_SESSION: Session = {
  datasetId: EXAMPLE_ID,
  fileName: 'tunekit-smoke.jsonl',
  promptCol: 'instruction',
  completionCol: 'response',
  rows: [
    { instruction: 'how do i reset my pasword', response: 'click forgot password' },
    { instruction: 'how do i reset my pasword', response: 'click forgot password' },
    { instruction: 'What is a REST API?', response: '' },
    { instruction: 'Explain CSS grid', response: 'its a layout thing' },
    { instruction: 'Define recursion', response: 'a function that calls itself' },
    { instruction: 'what is git', response: 'version control' },
    { instruction: 'Explain HTTP status 404', response: 'not found' },
    { instruction: 'what is docker', response: 'containers' },
  ],
};
