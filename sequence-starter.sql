-- Follow-up emails for the "23 Signs Your Church Structure or System Is Broken" manual.
-- Review and edit before launch (also editable in Admin > Drip sequence).
-- Run BEFORE you have subscribers waiting, because it replaces the existing steps:  psql $DATABASE_URL -f sequence-starter.sql
-- Plain text is fine. Web addresses become links by themselves.
DELETE FROM sequence_steps;
INSERT INTO sequence_steps(day_offset,subject,body) VALUES
(2,'{{FirstName}}, start with sign number 1',$$Beloved {{FirstName}},

Have you opened your copy of 23 Signs Your Church Structure or System Is Broken?

If not, do not try to read it all at once. Start with sign number 1:

"The church cannot function without you for more than two weeks."

Be honest with yourself. If you travelled or fell sick for two weeks, what would stop? Would follow-up stop? Would the leaders still make decisions?

As I say in the introduction, use the manual as a mirror. Not to judge yourself harshly, but to see clearly. Because what you cannot see, you cannot fix.

Reply and tell me what you found. I read every reply.

Blessings,
Kevin Ashwe$$),

(5,'What Bishop Felix found in his church',$$Beloved {{FirstName}},

Bishop Felix Young is the General Overseer of Greenfield Ministry in Nigeria. This is what he wrote to me:

"Your teachings have encouraged me to examine my church structure and identify the skills I lack. With the materials provided, I have been able to improve myself and train my ministers effectively."

Notice what he did first. He examined his structure. Then he found what was missing. Then he trained his people.

That is exactly what the 23 signs are for. They are not there to discourage you. They show you where to start.

Go through the list this week and tick every sign you see in your church. You may find more than you expected. That is fine. Every pastor I know has found some.

Blessings,
Kevin$$),

(8,'Fix three signs, not twenty-three',$$Beloved {{FirstName}},

By now you may have ticked several of the 23 signs. Please do not try to fix them all at once.

Here is a simple way to begin:

1. Choose the three signs that hurt your church the most.
2. For each one, ask: who, apart from me, could carry this with some training?
3. Write down how the task should be done, step by step, so it does not live only in your head.

That third step matters more than it looks. Remember sign 14: "Nothing in the Church Is Documented." When everything lives in the pastor's head, every question ends with "Ask Pastor." 

A church grows when its work is shared by a trained team, not carried by one person. Structure is simply how you make that happen.

Which three did you choose? Hit reply and tell me.

Blessings,
Kevin$$),

(12,'The tools to fix what you found',$$Beloved {{FirstName}},

The manual shows you what is broken. Fixing it means putting real structure in place: clear roles, job descriptions, written processes and policies, and a way to train your workers.

Building all of that from scratch takes years. I know, because I did it.

So I put everything I use into one bundle: the Efficient Church Structure and System Bundle. It has helped hundreds of ministries, and it is now updated. Inside you get:

- A done-for-you church structure for all departments, from organogram to department functions
- Standard operating procedures for every department: ushers, choir, media, children, follow-up, finance and more
- A training manual for your workers and a code of conduct for your leaders
- A follow-up and discipleship manual to keep the visitors who come
- Checklists for every department and over 28 ready-to-use templates

Pst Caleb from Ireland said it well: "Some materials can only be fully valued when you have personally experienced the problems they were designed to solve."

If the 23 signs showed you some of those problems, you can get the bundle here:
https://kevinashwe.selar.com/016120o510

If the materials do not add value to your ministry after you apply them, you can ask for a refund.

Blessings,
Kevin$$),

(15,'Can I ask you something, {{FirstName}}?',$$Beloved {{FirstName}},

Apostle Thabo Tukela from South Africa wrote to me:

"I've been looking for these materials for many years and I never found them until I met you."

Maybe you have been searching too. If so, you do not need to keep building everything alone.

The Efficient Church Structure and System Bundle gives you the roles, systems and training materials in one place, ready to use with your team:
https://kevinashwe.selar.com/016120o510

Questions about the bundle? Message us on WhatsApp: +2348062226124.

And if now is not the right time, that is fine. Just reply and tell me your biggest church challenge right now. I will point you to the most helpful thing I have.

Blessings,
Kevin$$);
-- The last two emails sell the bundle, so people who already bought THE BUNDLE do not get them (they still get everything else).
UPDATE sequence_steps SET skip_tag='bought-church-structure-bundle' WHERE body ILIKE '%selar.com/016120o510%';
