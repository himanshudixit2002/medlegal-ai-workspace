import type { DocumentKind, DocumentOrigin } from "./types";

export interface NewDocument {
  title: string;
  kind: DocumentKind;
  pages: string[];
  date?: string | null;
  provider?: string | null;
  origin?: DocumentOrigin;
}

/** Entirely fictional. Every name, facility, date, and email address is invented. */
export interface SampleCase {
  id: string;
  title: string;
  description: string;
  claimant_alias: string;
  contact_email: string;
  documents: NewDocument[];
}

export const ORTHO_SAMPLE: SampleCase = {
  id: "ortho-wc",
  title: "Orthopedic workers' comp evaluation",
  description: "Shoulder injury after a ladder fall, with a disputed history",
  claimant_alias: "Claimant Alder",
  contact_email: "claims.alder@example.com",
  documents: [
    {
      title: "Urgent care visit, 03/05/2025",
      kind: "visit",
      pages: [
        `SYNTHETIC RECORD - NOT A REAL PATIENT

NORTHGATE URGENT CARE (fictional)
Patient: "Alder" (alias)    Age: 46    Occupation: HVAC installer
Date of visit: 03/05/2025

CHIEF COMPLAINT
Right shoulder pain after a fall at work yesterday.

HISTORY
Patient reports he fell about four feet from an extension ladder on 03/04/2025 and landed on his outstretched right arm. Immediate pain. He notified his supervisor the same day.

EXAM
Right shoulder tender over the greater tuberosity. Active abduction limited to 90 degrees by pain. Sensation intact.

IMAGING
X-rays of the right shoulder, three views: no fracture or dislocation.

PLAN
Sling for comfort, ibuprofen 600 mg three times daily with food, light duty. Follow up with orthopedics within one week.`,
        `NORTHGATE URGENT CARE (fictional)
PATIENT INTAKE FORM - completed by patient 03/05/2025

Reason for visit: hurt R shoulder at work
Past medical problems: high blood pressure
Past injuries: R shoulder strain, 2021, resolved
Prior surgeries: none
Medications: lisinopril 10 mg daily
Allergies: none known`,
      ],
    },
    {
      title: "MRI right shoulder, 04/11/2025",
      kind: "imaging",
      pages: [
        `SYNTHETIC RECORD - NOT A REAL PATIENT

LARKSPUR IMAGING CENTER (fictional)
MRI RIGHT SHOULDER WITHOUT CONTRAST
Patient: "Alder" (alias)    Date of exam: 04/11/2025

CLINICAL INDICATION
Right shoulder pain and weakness after a fall on 03/04/2025.

FINDINGS
Rotator cuff: high-grade partial-thickness tear of the supraspinatus tendon involving about 70 percent of the tendon thickness. No full-thickness tear or retraction. No significant fatty atrophy.
AC joint: mild degenerative arthrosis.
Labrum and biceps tendon: intact.

IMPRESSION
1. High-grade partial-thickness supraspinatus tear.
2. Mild AC joint arthrosis, degenerative in appearance.`,
      ],
    },
    {
      title: "Physical therapy progress note, 06/20/2025",
      kind: "therapy",
      pages: [
        `SYNTHETIC RECORD - NOT A REAL PATIENT

HARBOR STREET PHYSICAL THERAPY (fictional)
PROGRESS NOTE
Patient: "Alder" (alias)    Date: 06/20/2025

Patient attended 12 of 18 authorized visits between 04/28/2025 and 06/20/2025. Four visits were cancelled by the patient because of work conflicts and two were not scheduled.

Pain at rest has improved from 6/10 to 3/10. Pain with overhead reaching is unchanged at 7/10. Supraspinatus strength 4-/5.

Patient states the injection on 06/03/2025 helped for about two weeks.

A separate discharge summary will be sent to the referring physician.`,
        `CEDAR HILL MEDICAL LABORATORY (fictional)
LABORATORY RESULTS
Patient: "Dogwood" (alias)    Date collected: 06/18/2025

Hemoglobin A1c: 6.1 percent (reference range 4.0 to 5.6)
Fasting glucose: 112 mg/dL (reference range 70 to 99)
Comment: results are consistent with prediabetes. Repeat testing in three months is suggested.`,
      ],
    },
    {
      title: "Orthopedic evaluation, 07/22/2025",
      kind: "evaluation",
      pages: [
        `SYNTHETIC RECORD - NOT A REAL PATIENT

LARKSPUR ORTHOPEDIC GROUP (fictional)
ORTHOPEDIC EVALUATION - WORKERS' COMPENSATION
Claimant: "Alder" (alias)    Date of evaluation: 07/22/2025
Evaluator: Dr. R. Fennimore (fictional)

HISTORY
Claimant states he fell approximately six feet from an extension ladder on 03/04/2025 and landed on his outstretched right arm. He was treated at an urgent care the next day and placed on light duty. An MRI on 04/11/2025 showed a high-grade partial-thickness supraspinatus tear.

He received a subacromial corticosteroid injection in this office on 06/03/2025 with about two weeks of partial relief. The injection procedure note is kept in a separate file.

Claimant denies any prior right shoulder problems.`,
        `EXAMINATION
Right shoulder forward flexion 120 degrees, abduction 105 degrees, external rotation 40 degrees. Positive Hawkins and empty can tests. Supraspinatus strength 4-/5. Distal sensation intact. Left shoulder normal.

IMPRESSION
1. High-grade partial-thickness right supraspinatus tear, more likely than not caused by the fall of 03/04/2025.
2. Mild AC joint arthrosis, likely pre-existing.

PLAN
Requesting authorization for right shoulder arthroscopy with rotator cuff repair. Conservative care has failed over four months. Modified duty: no overhead work and no lifting over 10 lb with the right arm. Not at maximum medical improvement. The utilization review response is due 08/05/2025.`,
      ],
    },
    {
      title: "Billing summary through 07/22/2025",
      kind: "billing",
      pages: [
        `SYNTHETIC RECORD - NOT A REAL PATIENT

ALDERTON CLAIMS SERVICES (fictional)
BILLING SUMMARY
Claimant: "Alder" (alias)

DATE        PROVIDER                      CODE   SERVICE                          AMOUNT BILLED   PAID AND ADJUSTED
03/05/2025  Northgate Urgent Care         99203  Office visit, new patient        $285.00         $171.00
03/05/2025  Northgate Urgent Care         73030  X-ray shoulder, two or more views  $148.00       $92.50
04/11/2025  Larkspur Imaging Center       73221  MRI upper joint without contrast  $1,850.00      $1,110.00
04/11/2025  Larkspur Imaging Center       73221  MRI upper joint without contrast  $1,850.00      $0.00
06/20/2025  Harbor Street Physical Therapy  97110  Therapeutic exercise, 12 visits  $2,160.00     $1,440.00
06/03/2025  Larkspur Orthopedic Group     20610  Large joint injection            $395.00         $237.00
07/22/2025  Larkspur Orthopedic Group     99456  Work-related evaluation          $950.00         $0.00`,
      ],
    },
    {
      title: "MRI right shoulder, fax copy",
      kind: "imaging",
      pages: [
        `SYNTHETIC RECORD - NOT A REAL PATIENT
RECEIVED BY FAX 07/18/2025

LARKSPUR IMAGING CENTER (fictional)
MRI RIGHT SHOULDER WITHOUT CONTRAST
Patient: "Alder" (alias)    Date of exam: 04/11/2025

CLINICAL INDICATION
Right shoulder pain and weakness after a fall on 03/04/2025.

FINDINGS
Rotator cuff: high-grade partial-thickness tear of the supraspinatus tendon involving about 70 percent of the tendon thickness. No full-thickness tear or retraction. No significant fatty atrophy.
AC joint: mild degenerative arthrosis.
Labrum and biceps tendon: intact.

IMPRESSION
1. High-grade partial-thickness supraspinatus tear.
2. Mild AC joint arthrosis, degenerative in appearance.`,
      ],
    },
  ],
};

export const SAMPLE_CASES: SampleCase[] = [
  ORTHO_SAMPLE,
  {
    id: "neuro-ime",
    title: "Neurological independent medical exam",
    description: "Post-concussion symptoms, with records that disagree",
    claimant_alias: "Claimant Birch",
    contact_email: "claims.birch@example.com",
    documents: [
      {
        title: "EMS run sheet, 11/16/2024",
        kind: "incident",
        pages: [
          `SYNTHETIC RECORD - NOT A REAL PATIENT

TRI-COUNTY EMS (fictional) - RUN SHEET
Date: 11/16/2024    Dispatch: 16:42    On scene: 16:51

34-year-old female, restrained driver, struck from behind while stopped at a light. Airbags did not deploy. Self-extricated and standing at roadside on arrival.

Brief LOC per bystander, duration unknown. Patient alert and oriented x4 on arrival. GCS 15. Complains of headache and neck stiffness.

Transported to St. Brannock Emergency Department.`,
        ],
      },
      {
        title: "Emergency department chart, 11/16/2024",
        kind: "visit",
        pages: [
          `SYNTHETIC RECORD - NOT A REAL PATIENT

ST. BRANNOCK EMERGENCY DEPARTMENT (fictional)
Patient: "Birch" (alias)    Date: 11/16/2024

HISTORY
Rear-end collision. Patient recalls her head striking the headrest. She denies loss of consciousness, vomiting, or vision changes. Headache 5/10.

EXAM
Neurological exam normal. Mild cervical paraspinal tenderness.

IMAGING
CT head without contrast: no hemorrhage or fracture.

DISCHARGE
Closed head injury, cervical strain. Return precautions given. Follow up with primary care in one to two weeks.`,
        ],
      },
      {
        title: "Primary care notes, 12/2024 to 02/2025",
        kind: "visit",
        pages: [
          `SYNTHETIC RECORD - NOT A REAL PATIENT

WILLOW BEND FAMILY MEDICINE (fictional)
Patient: "Birch" (alias)    Date of visit: 12/02/2024

Daily headaches, light sensitivity, and trouble concentrating since the collision on 11/16/2024. Off work since the collision.

Assessment: post-concussion syndrome.
Plan: start amitriptyline 10 mg nightly. Brain MRI ordered. May return to teaching half days on 01/13/2025 if improving.`,
          `WILLOW BEND FAMILY MEDICINE (fictional)
Patient: "Birch" (alias)    Date of visit: 02/10/2025

Headaches now three to four days per week. Tolerating half days since 01/13/2025. Sleep improved on amitriptyline.

Plan: continue amitriptyline. Cleared to resume full-time teaching on 03/03/2025. Referred for neuropsychological testing.`,
        ],
      },
      {
        title: "Neurology IME report, 06/10/2025",
        kind: "evaluation",
        pages: [
          `SYNTHETIC RECORD - NOT A REAL PATIENT

HARBORVIEW NEUROLOGY IME SERVICES (fictional)
INDEPENDENT MEDICAL EXAMINATION
Examinee: "Birch" (alias)    Date of examination: 06/10/2025
Examiner: Dr. S. Okonedo-Vale (fictional)    Requested by: defense counsel

HISTORY
Examinee reports that headaches continue daily and have not improved since the collision. She denies loss of consciousness at the scene. She mentioned migraines in college, treated with over-the-counter medication. She returned to full-time teaching on 03/03/2025.

RECORDS REVIEWED
EMS run sheet, emergency department chart, primary care notes, and a two-page neuropsychological summary dated 04/18/2025. The summary reports mild deficits in processing speed but does not include raw scores or validity testing. No report was available for the brain MRI ordered on 12/02/2024. No records before the collision were provided.`,
          `EXAMINATION
Alert and oriented. Cranial nerves II-XII intact, including normal fundi. Strength 5/5 throughout, reflexes 2+ and symmetric. Gait and tandem normal. MoCA 28/30, with two points lost on delayed recall. Mild tenderness over the bilateral occipital nerves.

OPINION
The examinee more likely than not sustained a mild concussion on 11/16/2024. Current headaches have features of both post-traumatic headache and migraine. Apportionment cannot be stated without pre-collision records. No objective neurological deficit on today's examination. No work restrictions are recommended from a neurological standpoint.

The examiner reserves the right to amend this opinion on receipt of the MRI and full neuropsychological data.`,
        ],
      },
    ],
  },
  {
    id: "spine-review",
    title: "Spine record review",
    description: "Disc herniation, a long gap in care, and new red-flag symptoms",
    claimant_alias: "Claimant Cedar",
    contact_email: "claims.cedar@example.com",
    documents: [
      {
        title: "Employer incident report, 08/19/2024",
        kind: "incident",
        pages: [
          `SYNTHETIC RECORD - NOT A REAL PATIENT

EMPLOYER INCIDENT REPORT
Employee: "Cedar" (alias)    Age: 52    Job: Warehouse supervisor
Date and time of incident: 08/19/2024, 10:15

Employee was lifting a pallet jack battery with one co-worker and felt a "pop" in his low back. He stopped work and reported it to the shift lead right away.

Employee stated he has never had back trouble before.`,
        ],
      },
      {
        title: "Occupational health note, 08/21/2024",
        kind: "visit",
        pages: [
          `SYNTHETIC RECORD - NOT A REAL PATIENT

MILLRACE OCCUPATIONAL HEALTH (fictional)
Patient: "Cedar" (alias)    Date of visit: 08/21/2024

Low back pain radiating to the left calf since a lifting injury on 08/19/2024. Straight leg raise positive on the left at 40 degrees. Left ankle reflex reduced.

Prior records on file include a 2019 chiropractic note for "intermittent LBP, no leg symptoms."

Plan: naproxen, no lifting over 15 lb, lumbar MRI.`,
        ],
      },
      {
        title: "MRI lumbar spine, 09/30/2024",
        kind: "imaging",
        pages: [
          `SYNTHETIC RECORD - NOT A REAL PATIENT

MERIDIAN IMAGING (fictional)
MRI LUMBAR SPINE WITHOUT CONTRAST
Patient: "Cedar" (alias)    Date of exam: 09/30/2024

FINDINGS
L5-S1: left paracentral disc herniation contacting the left S1 nerve root.
L2-L5: multilevel disc desiccation without significant stenosis.
No fracture. Conus normal.

IMPRESSION
Left paracentral L5-S1 disc herniation with S1 nerve root contact. Multilevel degenerative changes.`,
        ],
      },
      {
        title: "Spine clinic records, 11/2024 to 02/2025",
        kind: "procedure",
        pages: [
          `SYNTHETIC RECORD - NOT A REAL PATIENT

MERIDIAN SPINE CONSULTANTS (fictional)
PROCEDURE NOTE
Patient: "Cedar" (alias)    Date: 11/07/2024

Left S1 transforaminal epidural steroid injection under fluoroscopy. No complications. Pain before the procedure 8/10.

Phone follow-up 12/12/2024: pain reduced to 4/10 for five weeks, now returning.

EMG/NCS on 01/15/2025: findings consistent with left S1 radiculopathy.`,
          `MERIDIAN SPINE CONSULTANTS (fictional)
SURGICAL CONSULTATION
Patient: "Cedar" (alias)    Date: 02/26/2025

Persistent left leg pain despite medication and one injection. A 2022 lumbar x-ray is cited in the referral but the report was not received.

Recommendation: left L5-S1 microdiscectomy. Patient asked for time to consider.`,
        ],
      },
      {
        title: "Telephone note, 05/09/2025",
        kind: "correspondence",
        pages: [
          `SYNTHETIC RECORD - NOT A REAL PATIENT

MERIDIAN SPINE CONSULTANTS (fictional)
TELEPHONE NOTE
Patient: "Cedar" (alias)    Date: 05/09/2025, 16:20

Patient reports two days of new numbness in the groin and difficulty starting urination. Advised to go to the emergency department immediately.

No further contact is documented. No emergency department record has been received.`,
        ],
      },
    ],
  },
];
