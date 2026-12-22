/** Entirely fictional. Every name, facility, date, and email address is invented. */
export interface SampleCase {
  id: string;
  title: string;
  description: string;
  claimant_alias: string;
  contact_email: string;
  raw_notes: string;
}

export const SAMPLE_CASES: SampleCase[] = [
  {
    id: "ortho-wc",
    title: "Orthopedic workers' comp evaluation",
    description: "Shoulder injury after a ladder fall, surgery request pending",
    claimant_alias: "Claimant Alder",
    contact_email: "claims.alder@example.com",
    raw_notes: `SYNTHETIC RECORD - NOT A REAL PATIENT

ORTHOPEDIC EVALUATION - WORKERS' COMPENSATION
Claimant: "Alder" (alias)    Age: 46    Occupation: HVAC installer
Date of injury: 03/04/2025
Date of evaluation: 07/22/2025
Evaluator: Dr. R. Fennimore (fictional), Larkspur Orthopedic Group (fictional)

HISTORY
Claimant states he fell approximately six feet from an extension ladder on 03/04/2025 and landed on his outstretched right arm. He reported immediate right shoulder pain and notified his supervisor the same day. Seen at Northgate Urgent Care on 03/05/2025, where x-rays were read as negative for fracture. He was given a sling and ibuprofen and placed on light duty.

MRI of the right shoulder on 04/11/2025 showed a high-grade partial-thickness tear of the supraspinatus tendon with mild AC joint arthrosis. Claimant completed 12 of 18 authorized physical therapy visits between 04/28/2025 and 06/20/2025. The therapy discharge note is referenced but was not provided. A subacromial corticosteroid injection on 06/03/2025 gave about two weeks of partial relief.

Claimant denies prior right shoulder problems. However, the urgent care intake form lists "R shoulder strain, 2021, resolved." No records from 2021 were provided.

EXAMINATION
Right shoulder forward flexion 120 degrees, abduction 105 degrees, external rotation 40 degrees. Positive Hawkins and empty can tests. Supraspinatus strength 4-/5. Distal sensation intact. Left shoulder normal.

IMPRESSION
1. High-grade partial-thickness right supraspinatus tear.
2. Mild AC joint arthrosis, likely pre-existing.

PLAN
Requesting authorization for right shoulder arthroscopy with rotator cuff repair. Failed conservative care over four months. Modified duty: no overhead work, no lifting over 10 lb with the right arm. Not at maximum medical improvement. Utilization review response is due 08/05/2025.`,
  },
  {
    id: "neuro-ime",
    title: "Neurological independent medical exam",
    description: "Post-concussion symptoms with conflicting test results",
    claimant_alias: "Claimant Birch",
    contact_email: "claims.birch@example.com",
    raw_notes: `SYNTHETIC RECORD - NOT A REAL PATIENT

INDEPENDENT MEDICAL EXAMINATION - NEUROLOGY
Examinee: "Birch" (alias)    Age: 34    Occupation: Middle school teacher
Date of loss: 11/16/2024
Date of examination: 06/10/2025
Examiner: Dr. S. Okonedo-Vale (fictional), Harborview Neurology IME Services (fictional)
Requested by: defense counsel

HISTORY
Examinee was the restrained driver of a vehicle struck from behind at a stoplight on 11/16/2024. She recalls her head striking the headrest and denies loss of consciousness. The EMS run sheet records "brief LOC per bystander." CT head at St. Brannock Emergency Department on 11/16/2024 was negative for hemorrhage.

She reports daily headaches, light sensitivity, and trouble concentrating since the collision. She returned to teaching half days on 01/13/2025 and full time on 03/03/2025. Her primary care physician diagnosed post-concussion syndrome on 12/02/2024 and started amitriptyline 10 mg nightly.

RECORDS REVIEWED
St. Brannock ED chart, EMS run sheet, primary care notes through 02/2025, and a two-page neuropsychological summary dated 04/18/2025. The summary reports mild deficits in processing speed. It does not include raw scores or validity testing. A brain MRI was ordered on 12/02/2024, but no report was included. The examinee mentioned migraines in college. No records before the collision were provided.

EXAMINATION
Alert and oriented. Cranial nerves II-XII intact, including normal fundi. Strength 5/5 throughout, reflexes 2+ and symmetric. Gait and tandem normal. MoCA 28/30, with two points lost on delayed recall. Mild tenderness over the bilateral occipital nerves.

OPINION
The examinee more likely than not sustained a mild concussion on 11/16/2024. Current headaches have features of both post-traumatic headache and migraine. Apportionment cannot be stated without pre-collision records. No objective neurological deficit on today's examination. No work restrictions are recommended from a neurological standpoint. The examiner reserves the right to amend this opinion on receipt of the MRI and full neuropsychological data.`,
  },
  {
    id: "spine-review",
    title: "Spine record review",
    description: "Lumbar disc herniation with new red-flag symptoms",
    claimant_alias: "Claimant Cedar",
    contact_email: "claims.cedar@example.com",
    raw_notes: `SYNTHETIC RECORD - NOT A REAL PATIENT

RECORD REVIEW - LUMBAR SPINE
Claimant: "Cedar" (alias)    Age: 52    Occupation: Warehouse supervisor
Date of injury: 08/19/2024
Date of review: 05/14/2025
Reviewer: Dr. L. Prewitt-Hale (fictional), Meridian Spine Consultants (fictional)
No examination was performed. This opinion is based on records only.

SUMMARY OF RECORDS
08/19/2024 - Employer incident report. Claimant felt a "pop" in the low back while lifting a pallet jack battery.
08/21/2024 - Occupational health visit. Low back pain radiating to the left calf. Straight leg raise positive on the left at 40 degrees.
09/30/2024 - MRI lumbar spine. Left paracentral L5-S1 disc herniation contacting the left S1 nerve root. Multilevel disc desiccation.
11/07/2024 - Left S1 transforaminal epidural steroid injection. Pain reduced from 8/10 to 4/10 for five weeks.
01/15/2025 - EMG/NCS consistent with left S1 radiculopathy.
02/26/2025 - Surgical consultation recommended left L5-S1 microdiscectomy. Claimant asked for time to consider.
05/09/2025 - Telephone note. Claimant reports two days of new numbness in the groin and difficulty starting urination. Advised to go to the emergency department. No emergency department record was provided.

PRIOR HISTORY
A 2019 chiropractic record notes "intermittent LBP, no leg symptoms." A 2022 lumbar x-ray is cited in the surgical consultation, but the report was not provided.

ASSESSMENT
The left S1 radiculopathy is supported by consistent symptoms, imaging, and electrodiagnostic findings. Multilevel desiccation is degenerative and predates the injury. The telephone note of 05/09/2025 describes possible cauda equina symptoms. Whether the claimant was evaluated is unknown and should be confirmed immediately.

RECOMMENDATIONS
1. Confirm emergency evaluation and obtain those records urgently.
2. Obtain the 2022 x-ray report and complete 2019 chiropractic records.
3. Defer an opinion on permanent impairment until treatment is complete.`,
  },
];
