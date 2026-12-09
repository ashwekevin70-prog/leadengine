-- Follow-up emails for the "23 Signs Your Church Structure or System Is Broken" manual (version 2: 15 emails over 30 days).
-- Edit them in Admin > Drip sequence. The same emails are in src/sequence-v2.js.
-- Run BEFORE you have subscribers waiting, because it replaces the existing steps:  psql $DATABASE_URL -f sequence-starter.sql
-- Emails with a skip tag sell the bundle, so people who already bought it (tag bought-church-structure-bundle) do not get them.
DELETE FROM sequence_steps;
INSERT INTO sequence_steps(day_offset,subject,body,skip_tag) VALUES
(1,'{{FirstName}}, one quick thing',$$Beloved {{FirstName}},

Your copy of 23 Signs Your Church Structure or System Is Broken is in my first email to you, the one with the download button.

One quick favour. Please hit reply and type one word: "Received".

That helps us know you got the manual and we can progress on other ways we can help you fix your structure and system.

I'll be waiting for your response.

If you cannot find that email, look in Promotions or Spam. If it is there, move it to your main inbox.

If you have already replied, thank you. You do not need to do it again.

Blessings,
Kevin Ashwe
The School of the Local Church$$,NULL),
(3,'{{FirstName}}, start with sign number 1',$$Beloved {{FirstName}},

Have you opened your copy of 23 Signs Your Church Structure or System Is Broken?

If not, do not try to read it all at once. Start with sign number 1:

"The church cannot function without you for more than two weeks."

Be honest with yourself. If you travelled or fell sick for two weeks, what would stop? Would follow-up stop? Would the leaders still make decisions?

As I say in the introduction, use the manual as a mirror. Not to judge yourself harshly, but to see clearly. Because what you cannot see, you cannot fix.

Reply and tell me what you found. I read every reply.

Blessings,
Kevin Ashwe
The School of the Local Church$$,NULL),
(5,'What Bishop Felix found in his church',$$Beloved {{FirstName}},

Bishop Felix Young is the General Overseer of Greenfield Ministry in Nigeria. This is what he wrote to me:

"Your teachings have encouraged me to examine my church structure and identify the skills I lack. With the materials provided, I have been able to improve myself and train my ministers effectively."

Notice what he did first. He examined his structure. Then he found what was missing. Then he trained his people.

That is exactly what the 23 signs are for. They are not there to discourage you. They show you where to start.

Go through the list this week and tick every sign you see in your church. You may find more than you expected. That is fine. Every pastor I know has found some.

Blessings,
Kevin Ashwe
The School of the Local Church$$,NULL),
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
Kevin Ashwe
The School of the Local Church$$,NULL),
(10,'Why "Ask Pastor" is a warning sign',$$Beloved {{FirstName}},

Let me come back to a phrase you hear in many churches: "Ask Pastor."

Who leads the ushers on Sunday? Ask Pastor. Where do we keep the visitor cards? Ask Pastor. Can we buy new chairs? Ask Pastor.

It feels like faithfulness. But it is a warning sign. When everything passes through one person, the church can only grow as far as that person can stretch. And that person gets tired.

The answer is not to work harder. The answer is structure:

- Clear roles, so people know what is theirs to carry.
- Written processes, so the work does not live only in your head.
- Trained workers, so you can trust them with it.

That is what sets a church free to grow, and it sets you free to pray, study and lead.

In my next email I will show you the tools I use to put this structure in place, so you do not have to build it from nothing.

Blessings,
Kevin Ashwe
The School of the Local Church$$,NULL),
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
Kevin Ashwe
The School of the Local Church$$,'bought-church-structure-bundle'),
(13,'Draw your organogram this week',$$Beloved {{FirstName}},

Many Churches have departments.
Few Churches have a clear structure.

Ask your workers one question: "Who do you report to?"
If you get five different answers, or every answer is "Pastor", the structure is not clear.

An organogram fixes that. It is a simple picture of who leads what, and who reports to whom.

Here is how to draw one this week:

1. List every activity in your Church. Sunday service, ushering, choir, media, children, follow-up, finance, prayer, outreach.
2. Group them into departments. Keep it simple. Six to ten departments is enough for most Churches.
3. Put one leader over each department. One name, not a committee.
4. Draw who each leader reports to. Not everyone should report to you. Moses learned this from Jethro in Exodus 18.
5. Mark every empty box. Those are your gaps.

Then show it to your leaders and ask: "Is this how things really work here?"

Their answers will teach you a lot.

If you would rather start with a structure that is already done, the Efficient Church Structure and System Bundle has a complete Church structure for all departments, from the organogram to what each department does:
https://kevinashwe.selar.com/016120o510

Which department in your Church has no clear leader right now?

Blessings,
Kevin Ashwe
The School of the Local Church$$,'bought-church-structure-bundle'),
(14,'Why good workers quietly leave',$$Beloved {{FirstName}},

A worker joins the choir with joy.
Six months later, they stop coming.
Nobody asks why.

Most workers do not leave because they stopped loving God.
They leave because nobody told them what was expected.
Nobody trained them.
Nobody thanked them.

Here are three things you can do this month:

1. Write a short role description for every worker position. What they do, when they do it, and who they report to. One page is enough.
2. Train before you deploy. Even one hour with the department leader is better than putting someone to work on Sunday morning with no guidance.
3. Check in once a month. A five-minute conversation: "How is it going? What do you need from us?"

Clear roles.
Real training.
Simple care.

That is how people move from the crowd to the core.

The bundle has a training manual for your workers and a code of conduct for your leaders, so you do not have to write them from nothing:
https://kevinashwe.selar.com/016120o510

How many workers has your Church lost in the last year?

Blessings,
Kevin Ashwe
The School of the Local Church$$,'bought-church-structure-bundle'),
(15,'Questions pastors ask me about the bundle',$$Beloved {{FirstName}},

When I share the Efficient Church Structure and System Bundle, pastors often ask me the same questions. Here are my honest answers.

"My church is small. Is this for me?"
Yes. The best time to put structure in place is before the church grows, not after. Take what fits your church now and add the rest as you grow.

"I am not in Nigeria. Will it work for us?"
Ministries in many countries use it. Pastors have written to me from Ireland, South Africa and beyond. Church structure problems look the same everywhere.

"What if it does not help us?"
If the materials do not add value to your ministry after you apply them, you can ask for a refund.

"I have another question."
Message us on WhatsApp: +2348062226124. A real person will answer.

You can see everything inside the bundle here:
https://kevinashwe.selar.com/016120o510

Blessings,
Kevin Ashwe
The School of the Local Church$$,'bought-church-structure-bundle'),
(16,'The visitor you lost last Sunday',$$Beloved {{FirstName}},

Remember sign 4 in the manual: first time visitors rarely return.

Most of them did not leave because they disliked your Church.
They left because nobody reached out after they came.

Forms sitting in a box are not follow-up.

A simple follow-up system has three touches:

1. Within 24 hours: a call or message from the follow-up team. Not a long sermon. Just "We were glad you came. How can we pray for you?"
2. Within 7 days: a second call or a visit, and an invitation to something small, like a home group or a newcomers' meeting.
3. Within 30 days: connect them to one person and one group in the Church.

Then put one person in charge of the visitor register. Every Monday, they check that every visitor from Sunday got their first call.

When follow-up depends on who remembers, it fails.
When it is someone's job, it works.

The Efficient Church Structure and System Bundle includes a follow-up and discipleship manual, written to help you keep the visitors God sends you:
https://kevinashwe.selar.com/016120o510

How many visitors came last month, and how many came back?

Blessings,
Kevin Ashwe
The School of the Local Church$$,'bought-church-structure-bundle'),
(17,'Two people, one count sheet',$$Beloved {{FirstName}},

Money is one of the quickest ways to lose trust in a Church.
Not always because someone stole.
Often because nobody could show clearly what happened.

Paul was careful with the offering he carried to Jerusalem. He wrote: "For we are taking pains to do what is right, not only in the eyes of the Lord but also in the eyes of man." (2 Corinthians 8:21)

Here are four simple controls you can start this Sunday:

1. Never let one person count the offering alone. Two people, every time, and not from the same family.
2. Write the total on a count sheet, and let both people sign it.
3. Bank the money within the week, and keep the deposit slip with the count sheet.
4. Give your leaders a short report every month: what came in, what went out, and what is left.

This does not mean you do not trust your people.
It protects them.
It protects you.
And it protects the name of the Church.

The bundle includes standard operating procedures for every department, finance included, with checklists and templates you can use straight away:
https://kevinashwe.selar.com/016120o510

Who counts the offering in your Church today?

Blessings,
Kevin Ashwe
The School of the Local Church$$,'bought-church-structure-bundle'),
(18,'I''ve been looking for these for years',$$Beloved {{FirstName}},

Apostle Thabo Tukela from South Africa wrote to me:

"I've been looking for these materials for many years and I never found them until I met you."

Maybe you have been searching too. If so, you do not need to keep building everything alone.

The Efficient Church Structure and System Bundle gives you the roles, systems and training materials in one place, ready to use with your team:
https://kevinashwe.selar.com/016120o510

This is the last time I will write about the bundle for a while. From here on, my emails are about helping you build.

Blessings,
Kevin Ashwe
The School of the Local Church$$,'bought-church-structure-bundle'),
(22,'{{FirstName}}, what is your biggest challenge?',$$Beloved {{FirstName}},

I would like to know you better.

What is the biggest challenge in your church right now? Not the polite answer. The real one.

Is it workers who do not stay? Visitors who do not come back? Money? Leaders who do not agree? Doing everything yourself?

Hit reply and tell me in a sentence or two. I read every reply, and I will point you to the most helpful thing I have for it.

Blessings,
Kevin Ashwe
The School of the Local Church$$,NULL),
(26,'Write it down this week',$$Beloved {{FirstName}},

I have mentioned sign 14 more than once: "Nothing in the Church Is Documented." That is because it is the easiest sign to start fixing.

Here is one small step you can take this week.

Choose one task that happens every Sunday. It might be welcoming visitors, counting the offering or preparing the altar.

Then write down:

1. What the task is for.
2. Who does it.
3. The steps, in order.
4. What "done well" looks like.

Keep it to one page. Then give it to the person who does that task and ask: "Is anything missing?"

You have just written your first standard operating procedure. Do one each week, and in a few months your church will run on paper, not on memory.

Blessings,
Kevin Ashwe
The School of the Local Church$$,NULL),
(30,'What comes next from me',$$Beloved {{FirstName}},

It has been a month since you downloaded the 23 signs. Thank you for reading my emails.

From now on, I will write to you from time to time with practical help on church structure, systems and leadership. Short letters you can use the same week.

Two small requests:

1. If my letters are helping you, forward this one to a pastor or leader who needs it. They can get their own free copy of the manual here: https://join.kevinashwe.com
2. If you ever want to stop receiving my emails, the unsubscribe link is at the bottom of every one. No hard feelings.

Keep building. Your church is worth it.

Blessings,
Kevin Ashwe
The School of the Local Church$$,NULL);
