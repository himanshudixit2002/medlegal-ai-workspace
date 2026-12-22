import type { AnswerSegment } from "./ai/answers";
import { buildClaims } from "./ai/claims";
import type { CaseExtraction } from "./ai/schema";
import { describeDocument } from "./record-checks";
import { ORTHO_SAMPLE } from "./samples";
import type { CaseDocument, Claim } from "./types";

/**
 * The public demo. The output below was written by hand to match the format Claude
 * returns, so the demo needs no login and makes no API calls. It includes one quote that
 * isn't in the records, to show how the app catches it.
 */
const EXTRACTION: CaseExtraction = {
  specialty: "Orthopedics",
  urgency: "medium",
  incident_date: "2025-03-04",
  timeline: [
    { event: "Fell from an extension ladder at work and landed on the right arm", category: "injury", date: "2025-03-04", end_date: null, provider: "", quote: "fell about four feet from an extension ladder on 03/04/2025", document: 1, page: 1 },
    { event: "Urgent care visit: x-rays negative, sling and light duty", category: "visit", date: "2025-03-05", end_date: null, provider: "Northgate Urgent Care", quote: "X-rays of the right shoulder, three views: no fracture or dislocation.", document: 1, page: 1 },
    { event: "MRI showed a high-grade partial-thickness supraspinatus tear", category: "imaging", date: "2025-04-11", end_date: null, provider: "Larkspur Imaging Center", quote: "high-grade partial-thickness tear of the supraspinatus tendon involving about 70 percent of the tendon thickness", document: 2, page: 1 },
    { event: "Attended 12 of 18 authorized physical therapy visits", category: "therapy", date: "2025-04-28", end_date: "2025-06-20", provider: "Harbor Street Physical Therapy", quote: "Patient attended 12 of 18 authorized visits between 04/28/2025 and 06/20/2025.", document: 3, page: 1 },
    { event: "Corticosteroid injection with about two weeks of partial relief", category: "procedure", date: "2025-06-03", end_date: null, provider: "Larkspur Orthopedic Group", quote: "subacromial corticosteroid injection in this office on 06/03/2025 with about two weeks of partial relief", document: 4, page: 1 },
    { event: "Orthopedic evaluation requested authorization for surgery", category: "evaluation", date: "2025-07-22", end_date: null, provider: "Larkspur Orthopedic Group", quote: "Requesting authorization for right shoulder arthroscopy with rotator cuff repair.", document: 4, page: 2 },
  ],
  key_findings: [
    { finding: "The evaluator links the tear to the fall", stance: "supports", quote: "more likely than not caused by the fall of 03/04/2025", document: 4, page: 2 },
    { finding: "AC joint arthrosis appears degenerative rather than traumatic", stance: "challenges", quote: "Mild AC joint arthrosis, degenerative in appearance.", document: 2, page: 1 },
    { finding: "The claimant has reached maximum medical improvement", stance: "neutral", quote: "Claimant has reached maximum medical improvement", document: 4, page: 2 },
  ],
  contradictions: [
    {
      issue: "Whether the claimant had an earlier right shoulder injury",
      first: { says: "No earlier problems", quote: "Claimant denies any prior right shoulder problems.", document: 4, page: 1 },
      second: { says: "A strain in 2021", quote: "Past injuries: R shoulder strain, 2021, resolved", document: 1, page: 2 },
    },
    {
      issue: "How far the claimant fell",
      first: { says: "About four feet", quote: "he fell about four feet from an extension ladder", document: 1, page: 1 },
      second: { says: "Approximately six feet", quote: "he fell approximately six feet from an extension ladder", document: 4, page: 1 },
    },
  ],
  missing_records: [
    { record: "Physical therapy discharge summary", why_it_matters: "Shows function when conservative care ended", quote: "A separate discharge summary will be sent to the referring physician.", document: 3, page: 1 },
    { record: "Injection procedure note, 06/03/2025", why_it_matters: "Documents failed conservative care", quote: "The injection procedure note is kept in a separate file.", document: 4, page: 1 },
  ],
  diagnoses: [
    { diagnosis: "High-grade partial-thickness right supraspinatus tear", code: "", body_region: "shoulder", pre_existing: false, quote: "High-grade partial-thickness right supraspinatus tear", document: 4, page: 2 },
    { diagnosis: "Mild AC joint arthrosis", code: "", body_region: "shoulder", pre_existing: true, quote: "Mild AC joint arthrosis, likely pre-existing.", document: 4, page: 2 },
  ],
  medications: [
    { medication: "Ibuprofen", dose: "600 mg three times daily", reason: "Shoulder pain", quote: "ibuprofen 600 mg three times daily with food", document: 1, page: 1 },
    { medication: "Lisinopril", dose: "10 mg daily", reason: "", quote: "Medications: lisinopril 10 mg daily", document: 1, page: 2 },
  ],
  work_status: [
    { capacity: "restricted", restrictions: "Light duty", date: "2025-03-05", end_date: null, quote: "three times daily with food, light duty", document: 1, page: 1 },
    { capacity: "restricted", restrictions: "No overhead work and no lifting over 10 lb with the right arm", date: "2025-07-22", end_date: null, quote: "Modified duty: no overhead work and no lifting over 10 lb with the right arm.", document: 4, page: 2 },
  ],
  bills: [
    { service: "Office visit, new patient", code: "99203", provider: "Northgate Urgent Care", date: "2025-03-05", billed: 285, paid: 171, quote: "03/05/2025 Northgate Urgent Care 99203 Office visit, new patient $285.00 $171.00", document: 5, page: 1 },
    { service: "X-ray shoulder, two or more views", code: "73030", provider: "Northgate Urgent Care", date: "2025-03-05", billed: 148, paid: 92.5, quote: "03/05/2025 Northgate Urgent Care 73030 X-ray shoulder, two or more views $148.00 $92.50", document: 5, page: 1 },
    { service: "MRI upper joint without contrast", code: "73221", provider: "Larkspur Imaging Center", date: "2025-04-11", billed: 1850, paid: 1110, quote: "04/11/2025 Larkspur Imaging Center 73221 MRI upper joint without contrast $1,850.00 $1,110.00", document: 5, page: 1 },
    { service: "MRI upper joint without contrast", code: "73221", provider: "Larkspur Imaging Center", date: "2025-04-11", billed: 1850, paid: 0, quote: "04/11/2025 Larkspur Imaging Center 73221 MRI upper joint without contrast $1,850.00 $0.00", document: 5, page: 1 },
    { service: "Therapeutic exercise, 12 visits", code: "97110", provider: "Harbor Street Physical Therapy", date: "2025-06-20", billed: 2160, paid: 1440, quote: "06/20/2025 Harbor Street Physical Therapy 97110 Therapeutic exercise, 12 visits $2,160.00 $1,440.00", document: 5, page: 1 },
    { service: "Large joint injection", code: "20610", provider: "Larkspur Orthopedic Group", date: "2025-06-03", billed: 395, paid: 237, quote: "06/03/2025 Larkspur Orthopedic Group 20610 Large joint injection $395.00 $237.00", document: 5, page: 1 },
    { service: "Work-related evaluation", code: "99456", provider: "Larkspur Orthopedic Group", date: "2025-07-22", billed: 950, paid: 0, quote: "07/22/2025 Larkspur Orthopedic Group 99456 Work-related evaluation $950.00 $0.00", document: 5, page: 1 },
  ],
  draft_summary: `The claimant, an HVAC installer, reported a right shoulder injury after falling from an extension ladder on 03/04/2025. Urgent care x-rays the next day showed no fracture. An MRI on 04/11/2025 showed a high-grade partial-thickness supraspinatus tear and mild degenerative AC joint arthrosis.

He attended 12 of 18 authorized therapy visits and had an injection on 06/03/2025 with about two weeks of partial relief. On 07/22/2025, Dr. Fennimore attributed the tear to the fall and requested authorization for arthroscopic repair.

The records conflict on two points: the claimant denied earlier shoulder problems, but his intake form lists a 2021 strain, and the reported height of the fall changed from four feet to six.`,
  confidence_score: 0.86,
};

export const DEMO_DOCUMENTS: CaseDocument[] = ORTHO_SAMPLE.documents.map((document, index) => ({
  ...document,
  id: `demo-doc-${index + 1}`,
  document_date: describeDocument(document.title, document.pages).date,
  provider: describeDocument(document.title, document.pages).provider,
  // The fax copy and the misfiled lab page, as a careful staff member would leave them.
  excluded_pages: index === 5 ? [1] : index === 2 ? [2] : [],
  origin: "sample",
  fingerprint: "",
  created_at: "2025-07-28T00:00:00Z",
}));

export const DEMO_INCIDENT_DATE = EXTRACTION.incident_date;

export const DEMO_SUMMARY = EXTRACTION.draft_summary;

export const DEMO_CLAIMS: Claim[] = buildClaims(EXTRACTION, DEMO_DOCUMENTS).map((claim, index) => ({
  ...claim,
  id: `demo-claim-${index + 1}`,
  position: index + 1,
  original: { text: claim.text, date_text: claim.date_text, end_date_text: claim.end_date_text, data: claim.data },
  origin: "ai",
  status: "unreviewed",
  note: null,
  reviewed_by: null,
  reviewed_at: null,
}));

export const DEMO_QUESTIONS: { question: string; answer: AnswerSegment[] }[] = [
  {
    question: "Did he have shoulder problems before the fall?",
    answer: [
      { text: "The records disagree. ", citations: [] },
      { text: "At the 07/22/2025 evaluation he denied any earlier right shoulder problems, ", citations: [{ document_id: "demo-doc-4", page: 1, quote: "Claimant denies any prior right shoulder problems." }] },
      { text: "but his urgent care intake form lists a right shoulder strain in 2021 that had resolved.", citations: [{ document_id: "demo-doc-1", page: 2, quote: "Past injuries: R shoulder strain, 2021, resolved" }] },
      { text: " No records from 2021 are included.", citations: [] },
    ],
  },
  {
    question: "What are his current work restrictions?",
    answer: [
      { text: "No overhead work and no lifting over 10 lb with the right arm, as of 07/22/2025.", citations: [{ document_id: "demo-doc-4", page: 2, quote: "Modified duty: no overhead work and no lifting over 10 lb with the right arm." }] },
    ],
  },
  {
    question: "Is there a deadline coming up?",
    answer: [
      { text: "Yes. The utilization review response on the surgery request is due 08/05/2025.", citations: [{ document_id: "demo-doc-4", page: 2, quote: "The utilization review response is due 08/05/2025." }] },
    ],
  },
];
