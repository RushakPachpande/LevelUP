**Product Requirement Document (PRD)**

**1\. Product Overview**

**Product Name**

Level Up

**Purpose**

Develop a secure online assessment platform for students from Grades 5-8. Students will authenticate using a unique Registration ID, complete four subject-wise assessments sequentially, and the platform will capture detailed performance and response analytics for future evaluation.

![](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY2BgYGAAAAAFAAGKM+MAAAAAAElFTkSuQmCC)

**2\. Objectives**

- Secure student authentication
- Grade-specific assessment delivery
- Sequential subject progression
- Configurable assessment settings
- Detailed response analytics
- Resume interrupted assessments
- Easy administration through an Admin Panel

![](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY2BgYGAAAAAFAAGKM+MAAAAAAElFTkSuQmCC)

**3\. User Roles**

**Student**

- Login using Registration ID
- Attempt assessment
- Resume incomplete assessment
- Submit assessment

![](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY2BgYGAAAAAFAAGKM+MAAAAAAElFTkSuQmCC)

**Admin**

- Upload student database
- Upload question bank
- Configure assessments
- View reports
- Export reports

![](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY2BgYGAAAAAFAAGKM+MAAAAAAElFTkSuQmCC)

**4\. Student Journey**

Login

↓

Enter Registration ID

↓

Validate Registration ID

↓

Identify Grade

↓

Load Subject 1 (English)

↓

Answer Questions

↓

Subject Submitted

↓

Unlock Subject 2 (Math)

↓

Answer Questions

↓

Subject Submitted

↓

Unlock Subject 3 (Science)

↓

Answer Questions

↓

Subject Submitted

↓

Unlock Subject 4 (Social Science)

↓

Answer Questions

↓

Subject Submitted

↓

Assessment Completed

↓

Thank You Screen

![](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY2BgYGAAAAAFAAGKM+MAAAAAAElFTkSuQmCC)

**5\. Functional Requirements**

**5.1 Login**

**Student enters**

Registration ID

**System validates**

- Registration ID exists
- Student is active
- Grade assigned
- Current assessment progress

**System loads**

- Next pending subject

![](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY2BgYGAAAAAFAAGKM+MAAAAAAElFTkSuQmCC)

**5.2 Assessment Engine**

Each assessment consists of

- Grade-specific questions
- Subject-specific questions
- Configurable number of questions
- Configurable timer (Default: 60 minutes)

![](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY2BgYGAAAAAFAAGKM+MAAAAAAElFTkSuQmCC)

**Supported Question Types**

- Single Correct MCQ
- Multiple Correct MCQ
- Numerical Answer
- Subjective Answer
- Image-based MCQ
- Image Selection Questions

![](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY2BgYGAAAAAFAAGKM+MAAAAAAElFTkSuQmCC)

**Question Behaviour**

Questions appear one at a time.

Student can

- Answer
- Submit
- Move Next

Student cannot

- Skip
- Return
- Edit previous answer

![](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY2BgYGAAAAAFAAGKM+MAAAAAAElFTkSuQmCC)

**5.3 Timer**

Each subject has its own timer.

Default: 60 minutes

Configurable from Admin Panel.

System behaviour

- Countdown timer visible
- Warning before timer expiry (e.g., 5 minutes remaining)
- Auto-submit when timer reaches zero
- Timer stops immediately after submission

![](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY2BgYGAAAAAFAAGKM+MAAAAAAElFTkSuQmCC)

**5.4 Question Randomization**

Question Order: Randomized

MCQ Options: Randomized

Other question types: Displayed as configured

![](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY2BgYGAAAAAFAAGKM+MAAAAAAElFTkSuQmCC)

**5.5 Resume Assessment**

If the session is interrupted

Example:

Student submits Question 15 & Internet disconnects, After login ->System resumes from Question 16. Previous responses remain saved.

![](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY2BgYGAAAAAFAAGKM+MAAAAAAElFTkSuQmCC)

**5.6 Subject Progression**

Fixed Order

1. English
2. Mathematics
3. Science
4. Social Science

Business Rules

- Next subject unlocks only after previous subject submission.
- Completed subjects cannot be reopened.
- Student can continue another day.
- Only one attempt per subject.

![](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY2BgYGAAAAAFAAGKM+MAAAAAAElFTkSuQmCC)

**6\. Question Bank**

Each question contains:

- Question ID
- Grade
- Subject
- Question Type
- Question Text
- Image (optional)
- Options
- Correct Answer

![](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY2BgYGAAAAAFAAGKM+MAAAAAAElFTkSuQmCC)

**7\. Student Response Tracking**

For every submitted question, store:

- Student Name
- Student Email
- Student Phone
- School Name
- Registration ID
- Grade
- Subject
- Question ID
- Question Type
- Selected Answer
- Correct Answer
- Submission Timestamp
- Time Taken for Question
- Question Number

&nbsp;

For every subject, store:

- Subject Start Time
- Subject End Time
- Total Time Taken
- Time taken in each question
- Number of Questions Attempted
- Number of Questions Unanswered
- Auto Submitted (Yes/No)

&nbsp;

**8\. Student Database**

Each student record contains

- Registration ID
- Student Name
- Student Email
- Student Phone
- School Name
- Grade
- Current Subject
- Completed Subjects
- Assessment Status
- Last Login
- Last Activity Timestamp

&nbsp;

**9\. Admin Panel**

**Student Management**

- Upload Student Database
- Edit Student
- Activate/Deactivate Student
- Search Student

&nbsp;

**Question Management**

- Add Question
- Edit Question
- Delete Question
- Bulk Upload Questions
- Filter by Grade
- Filter by Subject
- Filter by Question Type

&nbsp;

**Assessment Configuration**

Admin can configure

- Questions per subject
- Subject timer
- Warning timer
- Subject sequence (currently fixed)
- Question shuffle
- Option shuffle
- Assessment availability

&nbsp;

**Reports**

Student-wise Report

Includes

- Student details
- Grade
- Subject
- Correct Answer
- Submitted Answer
- Time per Question
- Time per Subject
- Total Time
- Assessment Status
- Auto Submitted or Manual Submitted

Export

- Excel
- CSV

&nbsp;

**10\. Business Rules**

- Registration ID is the only login credential.
- Each Registration ID is unique.
- Students can access only their assigned grade.
- Subject order is fixed.
- One attempt per subject.
- Previously completed subjects cannot be reopened.
- Every submitted answer is immediately saved.
- Assessment resumes from the next unanswered question.
- Timer auto-submits the assessment upon expiry.
- Students only see a "Subject Completed" message after submission.

&nbsp;

**11\. Non-Functional Requirements**

**Performance**

- Support concurrent logins by multiple students.
- Page load within acceptable limits under peak usage.

**Security**

- Secure authentication using Registration ID.
- Encrypted storage of assessment data.
- Prevent unauthorized access to assessments.

**Reliability**

- Auto-save after every submitted answer.
- Resume capability after interruptions.
- Prevent data loss during connectivity issues.

**Usability**

- Responsive interface for desktop, tablet, and mobile.
- Simple navigation suitable for students.
- Clear timer visibility and warning notifications.

&nbsp;