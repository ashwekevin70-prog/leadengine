-- Drafted follow-up emails. Review and edit before launch (also editable in Admin > Drip sequence).
-- Run BEFORE you have subscribers waiting, because it replaces the placeholder steps:  psql $DATABASE_URL -f sequence-starter.sql
DELETE FROM sequence_steps;
INSERT INTO sequence_steps(day_offset,subject,body) VALUES
(2,'{{FirstName}}, have you opened your kit yet?',$$Hi {{FirstName}},

A quick check-in. Did you get a chance to open your Church Structures Starter Kit?

If not, start with just one page: the structure map. Many pastors find that seeing the church on one page shows exactly where the gaps are.

Reply and tell me which part is most useful to you. I read every reply.

Blessings,
Kevin Ashwe$$),
(4,'One thing to do before this Sunday',$$Hi {{FirstName}},

Here is one practical step you can take before this Sunday.

Write down every role in your church that depends on you personally. Then circle the three that someone else could carry with a little training.

That short list is where structure starts. It is how a church stops depending on one person and begins to grow through a team.

Blessings,
Kevin$$),
(7,'A quick question for you',$$Hi {{FirstName}},

I would like to know you better. What is the biggest challenge in your church right now?

- Building a reliable team
- Putting systems and policies in place
- Growing beyond the current size
- Something else

Just reply with a sentence. I will point you to the most helpful resource I have.

Blessings,
Kevin$$),
(10,'Why many churches stay the same size',$$Hi {{FirstName}},<br><br>Most churches do not stay small because of a lack of faith or effort. They stay small because everything runs through one person.<br><br>Structure and systems change that: clear roles, written processes, and leaders who know what is expected of them.<br><br>I have put what I teach on this into one complete bundle for pastors. You can see what is inside here:<br><a href="https://theschoolofthelocalchurch.com">https://theschoolofthelocalchurch.com</a><br><br>Blessings,<br>Kevin$$),
(14,'Is this the right season for your church?',$$Hi {{FirstName}},<br><br>If you have been thinking about putting real structure in your church, now is a good time to start. The complete bundle gives you the templates, policies and systems in one place, so you do not have to build them from scratch.<br><br><a href="https://theschoolofthelocalchurch.com">See what is inside</a><br><br>Questions? Just reply to this email.<br><br>Blessings,<br>Kevin$$);
