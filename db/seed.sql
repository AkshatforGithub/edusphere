INSERT INTO users (id, name, role) VALUES
  ('alex', 'Alex Rivera', 'learner'),
  ('sam', 'Sam Lee', 'learner'),
  ('jo', 'Jo Bennett', 'learner'),
  ('lin', 'Lin Park', 'learner'),
  ('maya', 'Maya Chen', 'instructor'),
  ('omar', 'Omar Haddad', 'author'),
  ('grace', 'Grace Kim', 'assessor'),
  ('admin', 'Dana Admin', 'admin');

INSERT INTO courses (id, title, description, category, price_cents, owner_id, prerequisite_course_id, published) VALUES
  (1, 'Intro to Data Science', 'Load, clean and explore real datasets, then write up what you find.', 'Data', 0, 'omar', NULL, true),
  (2, 'SQL Fundamentals', 'Query relational data with confidence: filters, sorting and joins.', 'Databases', 1900, 'maya', NULL, true),
  (3, 'Web Accessibility Basics', 'Build pages everyone can use, with semantic HTML and keyboard support.', 'Design', 0, 'maya', NULL, true),
  (4, 'Machine Learning Primer', 'Your first supervised models. Requires Intro to Data Science.', 'Data', 0, 'omar', 1, true),
  (5, 'Statistics Refresher', 'Means, spread and distributions. Still being written.', 'Data', 0, 'omar', NULL, false);
SELECT setval('courses_id_seq', 5);

INSERT INTO topics (id, course_id, title, position) VALUES
  (1, 1, 'Foundations', 1),
  (2, 1, 'Working with data', 2),
  (3, 2, 'Querying basics', 1),
  (4, 3, 'Essentials', 1),
  (5, 4, 'Supervised learning', 1),
  (6, 5, 'Describing data', 1);
SELECT setval('topics_id_seq', 6);

INSERT INTO lessons (id, topic_id, title, body, video_url, minutes, position) VALUES
  (1, 1, 'What is data science?', 'Data science turns raw data into decisions. It combines statistics, programming and domain knowledge. A typical project asks a question, gathers data, cleans it, explores it, models it and communicates the result.', 'mock://stream/ds-01', 6, 1),
  (2, 1, 'The data science workflow', 'The workflow is a loop: define the question, collect data, clean and prepare it, explore with summaries and charts, model, and finally communicate findings. Expect to revisit earlier steps as you learn more about the data.', 'mock://stream/ds-02', 8, 2),
  (3, 1, 'A tour of notebooks', 'Notebooks mix code, output and notes in one document. Run cells top to bottom, keep each cell small, and restart the kernel before sharing to make sure the notebook runs cleanly from scratch.', 'mock://stream/ds-03', 7, 3),
  (4, 2, 'Loading CSV files', 'CSV files store tables as plain text, one row per line and commas between values. Use pandas read_csv to load them. Check the delimiter, the header row and the encoding; set dtype or parse_dates when a column is read with the wrong type.', 'mock://stream/ds-04', 9, 1),
  (5, 2, 'Inspecting columns and types', 'Start every analysis with df.info(), df.describe() and df.head(). Look for numeric columns stored as text, unexpected null counts and categories with inconsistent spelling. value_counts() quickly shows the distinct values in a column.', 'mock://stream/ds-05', 8, 2),
  (6, 2, 'Cleaning messy data', 'Cleaning means fixing types, handling missing values and removing duplicates. Use dropna or fillna for missing values depending on whether the gap is meaningful, drop_duplicates for repeated rows, and str.strip().str.lower() to normalise text categories. Always record what you changed.', 'mock://stream/ds-06', 12, 3),
  (7, 3, 'SELECT and WHERE', 'SELECT chooses columns and FROM names the table. WHERE filters rows with conditions such as price > 10 or country = ''IN''. Combine conditions with AND and OR, and use IS NULL to find missing values.', 'mock://stream/sql-01', 10, 1),
  (8, 3, 'Sorting and limiting', 'ORDER BY sorts results ascending by default; add DESC for descending. LIMIT keeps only the first N rows, which is useful for top-N questions such as the five most expensive products.', 'mock://stream/sql-02', 7, 2),
  (9, 3, 'Joins', 'A JOIN combines rows from two tables using a matching key. INNER JOIN keeps only matches, LEFT JOIN keeps every row from the left table and fills missing matches with NULL.', 'mock://stream/sql-03', 12, 3),
  (10, 4, 'Why accessibility matters', 'Accessibility means people with disabilities can perceive, understand, navigate and interact with the web. It also helps everyone: captions help in noisy places and good contrast helps in sunlight. WCAG is the common standard.', 'mock://stream/a11y-01', 6, 1),
  (11, 4, 'Semantic HTML', 'Use the element that matches the meaning: button for actions, a for links, nav, main and headings for structure. Screen readers rely on these semantics. Every image needs alt text and every form input needs a label.', 'mock://stream/a11y-02', 8, 2),
  (12, 4, 'Keyboard navigation', 'Everything must work with a keyboard alone. Keep a visible focus outline, follow a logical tab order, and never trap focus. Custom widgets need tabindex and key handlers for Enter and Space.', 'mock://stream/a11y-03', 7, 3),
  (13, 5, 'What is supervised learning?', 'Supervised learning fits a model on examples with known answers, called labels. Regression predicts numbers and classification predicts categories.', 'mock://stream/ml-01', 9, 1),
  (14, 5, 'Train and test splits', 'Hold back part of the data as a test set the model never sees during training. A model that scores well on training data but poorly on test data is overfitting.', 'mock://stream/ml-02', 8, 2),
  (15, 6, 'Mean, median and mode', 'The mean is the average, the median is the middle value and the mode is the most common value. The median resists outliers better than the mean.', NULL, 6, 1);
SELECT setval('lessons_id_seq', 15);

INSERT INTO assessments (id, topic_id, title, max_attempts, pass_percent, due_at) VALUES
  (1, 2, 'Quiz: Data wrangling', 3, 70, now() + interval '7 days'),
  (2, 3, 'Quiz: SQL basics', 2, 70, now() + interval '14 days'),
  (3, 4, 'Quiz: Accessibility essentials', 3, 60, NULL),
  (4, 5, 'Quiz: ML basics', 3, 70, NULL);
SELECT setval('assessments_id_seq', 4);

INSERT INTO questions (assessment_id, prompt, options, correct_index, points, position) VALUES
  (1, 'Which pandas function loads a CSV file?', '["pd.open_csv", "pd.read_csv", "pd.load", "pd.csv"]', 1, 1, 1),
  (1, 'What does drop_duplicates() remove?', '["Null values", "Repeated rows", "Empty columns", "Outliers"]', 1, 1, 2),
  (1, 'Which call shows column types and null counts?', '["df.info()", "df.plot()", "df.tail()", "df.copy()"]', 0, 1, 3),
  (1, 'Best first step for text categories with mixed case and spaces?', '["Delete the column", "Normalise with strip and lower", "Fill with zeros", "Sort the column"]', 1, 1, 4),
  (2, 'Which clause filters rows?', '["ORDER BY", "WHERE", "LIMIT", "SELECT"]', 1, 1, 1),
  (2, 'Which join keeps every row from the left table?', '["INNER JOIN", "LEFT JOIN", "CROSS JOIN", "SELF JOIN"]', 1, 1, 2),
  (2, 'How do you sort from highest to lowest?', '["ORDER BY x DESC", "ORDER BY x ASC", "SORT x DOWN", "LIMIT x"]', 0, 1, 3),
  (3, 'Which element should trigger an action?', '["div", "span", "button", "section"]', 2, 1, 1),
  (3, 'What must every form input have?', '["A placeholder", "A label", "A border", "An id only"]', 1, 1, 2),
  (4, 'Predicting a house price is…', '["Classification", "Regression", "Clustering", "Ranking"]', 1, 1, 1),
  (4, 'Strong training score but weak test score means…', '["Underfitting", "Overfitting", "Perfect model", "Data leak fixed"]', 1, 1, 2);

INSERT INTO assignments (id, topic_id, title, instructions, rubric, pass_percent, due_at) VALUES
  (1, 2, 'Exploratory analysis report', 'Load the sample sales CSV, clean it, and write a short report with three insights. Paste your write-up and a link to your notebook.',
   '[{"criterion": "Data loading", "max": 5}, {"criterion": "Cleaning", "max": 5}, {"criterion": "Insights", "max": 5}, {"criterion": "Presentation", "max": 5}]', 60, now() + interval '2 days');
SELECT setval('assignments_id_seq', 1);

-- enrollments
INSERT INTO enrollments (user_id, course_id, status, created_at) VALUES
  ('alex', 1, 'active', now() - interval '10 days'),
  ('alex', 3, 'completed', now() - interval '20 days'),
  ('sam', 1, 'active', now() - interval '12 days'),
  ('jo', 1, 'active', now() - interval '20 days'),
  ('lin', 1, 'active', now() - interval '15 days'),
  ('lin', 3, 'active', now() - interval '5 days');

INSERT INTO lesson_progress (user_id, lesson_id, completed_at)
SELECT 'alex', id, now() - interval '3 days' FROM lessons WHERE id IN (1, 2, 3, 4, 5, 10, 11, 12)
UNION ALL SELECT 'sam', id, now() - interval '2 days' FROM lessons WHERE topic_id IN (1, 2)
UNION ALL SELECT 'jo', 1, now() - interval '19 days'
UNION ALL SELECT 'lin', id, now() - interval '4 days' FROM lessons WHERE topic_id IN (1, 2)
UNION ALL SELECT 'lin', 10, now() - interval '4 days';

INSERT INTO attempts (user_id, assessment_id, attempt_no, status, answers, score, max_score, percent, passed, assessment_version, started_at, submitted_at) VALUES
  ('alex', 3, 1, 'graded', '[2, 1]', 2, 2, 100, true, 1, now() - interval '18 days', now() - interval '18 days'),
  ('sam', 1, 1, 'graded', '[1, 0, 0, 2]', 2, 4, 50, false, 1, now() - interval '2 days', now() - interval '2 days'),
  ('sam', 1, 2, 'graded', '[1, 1, 0, 1]', 4, 4, 100, true, 1, now() - interval '1 day', now() - interval '1 day'),
  ('lin', 1, 1, 'graded', '[0, 0, 1, 2]', 0, 4, 0, false, 1, now() - interval '3 days', now() - interval '3 days'),
  ('lin', 1, 2, 'graded', '[1, 0, 1, 3]', 1, 4, 25, false, 1, now() - interval '2 days', now() - interval '2 days');

INSERT INTO submissions (user_id, assignment_id, content, file_url, submitted_at) VALUES
  ('sam', 1, 'Cleaned 1,204 rows (dropped 31 duplicates, filled missing regions with "Unknown"). Insights: 1) Q4 sales are 38% of the year. 2) Two products drive half of revenue. 3) Returns spike in January.', 'https://notebooks.example.com/sam/eda', now() - interval '20 hours');

INSERT INTO certificates (code, user_id, course_id, issued_at) VALUES
  ('ES-4F2A9C', 'alex', 3, now() - interval '12 days');

INSERT INTO notifications (user_id, kind, message, read, created_at) VALUES
  ('alex', 'certificate', 'Certificate issued for Web Accessibility Basics', true, now() - interval '12 days'),
  ('alex', 'deadline', 'Exploratory analysis report is due in 2 days', false, now() - interval '1 hour'),
  ('sam', 'grade', 'Quiz: Data wrangling graded: 100% (passed)', false, now() - interval '1 day'),
  ('grace', 'review', 'New submission from Sam Lee: Exploratory analysis report', false, now() - interval '20 hours');
