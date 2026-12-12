// The two-month letters, rewritten for depth (Kevin Ashwe, December 2026). Same days, same testimonies, same rules as
// sequence-v4.js; each letter now teaches one sharp idea with a tool the pastor can use that week.
// Swapped in once by upgradeLetters (sequence-upgrade.js), only for letters still word for word as first sent.
// Day 1 now delivers the online scorecard ({{SCORECARD_LINK}}) and a link for the pastor's leaders ({{TEAM_SCORECARD_LINK}}).
const SIG = 'Blessings,\nKevin Ashwe\nThe School of the Local Church';
const BUNDLE = 'https://kevinashwe.selar.com/016120o510';
const TAG = 'bought-church-structure-bundle';
const e = (day, subject, preheader, body, extra = {}) => ({ day, subject, preheader, body: `Beloved {{FirstName}},\n\n${body.trim()}`.replace('{{SIG}}', SIG), skip_tag: null, buyer_subject: null, buyer_body: null, ...extra });

export const LETTERS = [
e(1, 'Your scorecard is ready (and one for your leaders)', 'Ten minutes on your phone. Then let your leaders score it too.', `
Yesterday I sent you the book. Today I am sending you the most useful part of it, ready to use on your phone.

It is the Church Structure Scorecard: 23 signs, each scored 0, 1 or 2, in about ten minutes.

{{SCORECARD_LINK}}

Three rules for an honest score:

1. Do it alone first. Score the Church you led last Sunday, not the Church you are praying for.

2. When you are torn between two numbers, choose the higher one. Pastors almost always score their own Church too kindly.

3. Look at your highest root, not only your total. That root is where you start.

Then do what most pastors never do. Send the scorecard to two or three leaders you trust and let them score the Church on their own:

{{TEAM_SCORECARD_LINK}}

How you will see their results: each time a leader finishes, I send you an email, and their answers appear on your scorecard page (the first button above), next to yours, with the signs where you see things most differently. Where you gave a sign 0 and a leader gave it 2, you have found your most important conversation. Very often the pastor is the last person to see what everyone else already sees.

The same page shows your way forward: where to start and your first three steps.

Rev. Elisha Nehemiah from Kenya wrote: "Your manual gave language to silent burdens, clarity to hidden dysfunctions, and courage to confront what has long been tolerated."

The scorecard names it. My next lessons show you how to fix it, root by root.

{{SIG}}

P.S. Keep the link. Take the scorecard again in three months and you will see, in numbers, what has changed.`),

e(3, "Why Apostle Goma's workers apologised to him", 'Most worker problems are expectation problems.', `
Apostle Goma Raphael leads Glory Domain International in Accra, Ghana. He gave his workers a book on faithful service. Then this happened:

"Imagine some of them apologising to me after reading the book, pointing out their wrongs. Every one of them has become easier to lead and be trained."

Here is what most pastors miss. A worker who comes late, skips rehearsal or disappears for a month is rarely rebellious. Nobody ever told them, clearly and in writing, what was expected.

You cannot correct someone for breaking a rule they never knew.

So before you correct anyone this year, give every worker a one-page worker covenant. Five lines are enough:

1. I will be at my post 30 minutes before service.
2. I will attend the monthly workers' meeting.
3. If I cannot serve, I will tell my head of department 48 hours ahead.
4. I will serve with the same attitude whether the pastor is watching or not.
5. I will submit to correction from my head of department.

Read it together. Let each worker sign it. Renew it every January.

Now when someone drifts, the conversation is no longer "Pastor is angry with me." It is "Brother, you signed this. What happened?" That is a conversation a worker can accept.

"Moreover it is required in stewards, that a man be found faithful." (1 Corinthians 4:2, KJV)

Faithfulness can be taught. Expectations make it measurable.

{{SIG}}

P.S. Bishop Benson Egwebe called my book The Faithful Church Worker "a good book needed by all Pastors who want their members and Church to grow." If you would like to know more about it for your workers, just reply and ask.`),

e(5, 'What to say when you call a first timer', 'Three touches in seven days, and the words to use.', `
A first timer decides whether to return within the first week. Not on their second Sunday. During the week after their first.

So one phone call is not enough. Use the three touch rule:

Touch 1, within 48 hours: a phone call.
Touch 2, midweek: a short message. "It was good to have you on Sunday. We are praying for you."
Touch 3, the next Sunday: someone greets them by name at the door.

Being remembered by name on the second visit is what turns a visitor into a member.

For the call, give your follow-up worker these words:

"Good evening, is this Brother John? My name is Grace from Grace Chapel. I am calling to thank you for worshipping with us on Sunday. How did you find the service?"

Then listen. Do not defend anything.

"Is there anything we can pray with you about this week?"

Write it down. Pray for one minute if they agree. Then close: "I will look out for you on Sunday."

Under five minutes. Warm, never pushy.

Now measure it. Count your first timers this quarter, then count how many are still attending eight weeks later. That one number, your retention rate, tells you more about your Church than your attendance does.

{{SIG}}

P.S. Whoever makes the calls, give them the list of first timers every Monday morning. A name on paper gets called. A name kept in memory gets forgotten.`),

e(7, 'Pastor, who is pastoring you?', 'Sign 21 is where the other 22 end up.', `
Sign 21 in the book says: "You Are Exhausted, Disillusioned, and Questioning Your Calling."

It is not a separate problem. It is the bill for every other sign. When nobody knows who is responsible for what, everything comes back to you. When nothing is written down, you repeat yourself every week. Over the years, it adds up in your body, your marriage and your prayer life.

So today, a letter about you. Check four tanks:

1. Spirit. When did you last read the Bible for your own soul, not for Sunday's sermon?

2. Body. Are you sleeping at least six hours? When did you last take a full day off?

3. Family. Does your spouse get your best hours, or your leftovers?

4. Friendship. Is there one person, outside your Church, who can ask you hard questions?

If two of the four are empty, you are not lazy and you are not backsliding. You are carrying a structure that was built to depend on one person.

"Come ye yourselves apart into a desert place, and rest a while: for there were many coming and going, and they had no leisure so much as to eat." (Mark 6:31, KJV)

Jesus gave His disciples rest while the crowd was still coming.

Pst Felix Idubor wrote to me: "If I had known all these teachings, I wouldn't have made the many mistakes I made." Many of those mistakes are made by tired pastors.

{{SIG}}

P.S. If you are tired right now, reply with one word: "Tired." I will pray for you by name.`),

e(9, 'From the car park to the closing prayer', 'You cannot see your Church the way a visitor does. Borrow someone who can.', `
You cannot see your own Church as a visitor sees it. You know where the toilets are. You know why the service starts 20 minutes late. Visitors do not.

So borrow a pair of fresh eyes.

Ask a trusted believer from another Church, someone your members do not know, to visit next Sunday as a first timer. Ask them to score nine moments from 1 to 5, and to write one sentence on each:

1. Finding the place and parking
2. The welcome at the door
3. Finding a seat
4. Starting on time
5. Where the children go, and whether it felt safe
6. Announcements: short and clear, or long and confusing?
7. The message: could a newcomer follow it?
8. The close: did they know their next step?
9. After service: did anyone talk to them?

Then take them to lunch and listen. Do not explain or defend. Just write.

Most pastors who do this discover the same thing: the problem was never the preaching. It was moments 2, 3 and 9, and every one of them depends on a team that knows its job.

Fix the lowest score first. Then invite another secret visitor in three months.

"Let all things be done decently and in order." (1 Corinthians 14:40, KJV)

{{SIG}}

P.S. Do not ask a member to be your secret visitor. They already see through your eyes.`),

e(11, 'Every sermon needs a Monday', 'Preach for a decision, not an impression.', `
Most sermons create an impression. Few create a decision.

An impression is "That was powerful." A decision is "This week I will call my brother and forgive him."

Impressions fade by Tuesday. Decisions change lives.

Before you preach, answer three questions on paper:

1. What? The one truth, in one sentence.
2. So what? Why it matters to a member's real life this week.
3. Now what? One specific action. Who, what and when.

If you cannot answer the third question, you have a lecture, not a sermon.

Then build a Monday for every message:

1. Send a short message on Monday with the one sentence and the action.
2. Give your house fellowship leaders three discussion questions on the same text.
3. On Sunday, ask one or two people to share in a minute what happened when they acted.

That last step matters most. When members hear an ordinary person obey the word, obeying becomes normal in your Church.

"But be ye doers of the word, and not hearers only, deceiving your own selves." (James 1:22, KJV)

Pastor Demola Atanda wrote that clear, simple teaching "has helped me in having better relationship with my Church members and it has helped my members too."

{{SIG}}

P.S. Before you preach, write down the one sentence you want your Church to remember. If you cannot write it, the people will not remember it.`),

e(13, 'What pastors in five countries told me', 'Different countries. Same problems. Same tools.', `
For two weeks I have shown you what is broken and why. Today, the honest question: why do so many pastors who know this still do not fix it?

Not because they do not care. Because building it from nothing is a huge amount of work. Job descriptions for every role. Procedures for every department. Forms, checklists, a finance manual, a follow-up system. Most pastors start, get busy, and the papers stay half written.

That is why I wrote it all for you.

From Ireland, Pst Caleb T:
"Having faced challenges with structure, follow-up, workers, retention and sustainable systems, I now understand the importance of what you have put together."

From South Africa, Apostle Thabo Tukela:
"I've been looking for these materials for many years and I never found them until I met you."

From the United States, Rev T C:
"The material I've gotten from you is like nothing I've ever seen."

From Ghana, Rev Dan Ashley:
"These manuals are a blessing to me and the church."

From Nigeria, Pst Joshua Adelana:
"The first book I bought from you is a game changer in my local Church. So I am hungry for more."

The Efficient Church Structure and System Bundle gives you the organogram, the procedures, the manuals and over 52 templates, ready to adapt to your Church this month instead of writing them over the next two years:
${BUNDLE}

If the materials do not add value to your ministry after you apply them, you can ask for a refund.

{{SIG}}

P.S. Tomorrow I will answer the questions pastors ask me most about the bundle.`, { skip_tag: TAG, buyer_body: `Beloved {{FirstName}},

For two weeks I have shown you what is broken and why. You already have the bundle that fixes it. So here is the honest question: is it working in your Church yet, or is it sitting in a folder?

From Ireland, Pst Caleb T:
"Having faced challenges with structure, follow-up, workers, retention and sustainable systems, I now understand the importance of what you have put together."

From Nigeria, Pst Joshua Adelana:
"The first book I bought from you is a game changer in my local Church. So I am hungry for more."

What made the difference for them was not owning the materials. It was using them, one department at a time.

Here is the simplest way to start: take your highest root from the scorecard, find the matching material in the bundle, and give it to one leader this week with a date to report back.

If you have a question about using any of the materials, just reply and ask. I read every message.

${SIG}` }),

e(20, 'Raise more preachers in your Church', 'Never let anyone preach on Sunday whom you have not heard twice in a smaller room.', `
If you fell sick this Sunday, who would preach?

In many Churches the honest answer is "nobody I trust." So the pastor preaches sick, tired and travelling, and the Church can only grow as far as one voice can carry it.

Paul built differently. He told Timothy to commit the word to faithful men who could teach others also. That is a pipeline, not a hope.

Here is a four stage preaching pipeline:

1. A five minute devotion at a workers' meeting.
2. A twenty minute message at midweek service or a house fellowship.
3. A Sunday message with you present, and feedback the same day.
4. A Sunday message on their own.

One rule protects your pulpit: nobody moves to the next stage until you have heard them twice at the current one.

Make feedback simple. After every message, three questions, always in private:

What was the one point?
Did the Scripture carry the message, or only decorate it?
What was the one action?

Ask them to send you their outline a week ahead. Most weak sermons can be fixed on paper before they are preached.

"The things that thou hast heard of me among many witnesses, the same commit thou to faithful men, who shall be able to teach others also." (2 Timothy 2:2, KJV)

Raising preachers does not reduce your authority. It multiplies your teaching.

{{SIG}}

P.S. If you have a question about starting a preaching class in your Church, just reply and ask. I am happy to help.`),

e(22, "Children's Church: safe, structured, loved", 'One incident can undo twenty years of ministry.', `
Young parents decide whether to return based on one question: "Was my child safe and happy?"

And there is a harder truth. One incident in children's Church, one child released to the wrong person or one worker alone with a child, can undo twenty years of ministry in a single week.

So treat children's Church as a system, not a side ministry. Four non-negotiables:

1. The two adult rule. No worker is ever alone with a child. Not in a classroom, not in a car, not in a toilet corridor. This protects the children and your workers.

2. Matching tags. At drop-off, the parent gets a numbered card and the child gets the same number. Children are released only to the person holding the card. A simple pack of numbered cards costs almost nothing.

3. Known workers. Nobody serves with children until they have been in your Church for six months and the head of department has agreed. Keep a written list.

4. A prepared lesson. Story, memory verse, activity and prayer, ready before Sunday morning, not invented on the spot.

Then add one thing parents notice: at pick-up, tell them what their child learned. The lesson continues at home, and the family feels cared for.

"Suffer little children, and forbid them not, to come unto me: for of such is the kingdom of heaven." (Matthew 19:14, KJV)

{{SIG}}

P.S. If your children's Church has no check-in and check-out system yet, start this Sunday with numbered cards at the door.`),

e(24, 'Ushers and greeters: the first ten minutes', 'Give every usher a zone, not a duty.', `
Visitors decide how they feel about your Church before the first song. Those first ten minutes belong to your ushers and greeters.

Most Churches have ushers who stand around until something goes wrong. The fix is simple: give every usher a zone, not a vague duty.

1. Divide the hall into zones. Front left, front right, back, the entrance, the children's corridor. One usher owns each zone for the whole service.

2. Own means notice. In their zone, the usher spots the empty seat, the crying baby, the elderly woman who needs water, the visitor sitting alone.

3. Hold a five minute huddle before service. Pray together, confirm zones, and share one instruction for the day.

4. Use a hand-off card. When a greeter meets a first timer, they write the name on a small card and walk the visitor to an usher, who seats them next to a friendly member. After service, the card goes to the follow-up team. No visitor leaves unknown.

5. Review once a month. What did we miss? Who needed help and did not get it?

Bro Sunny Igwe Augustine wrote to me: "I have improved in my services in house of God, because of the insight from your writing." Workers improve fast when someone shows them exactly how.

{{SIG}}

P.S. If you would like a ready-made training for this team, my Greeters Team Training Manual covers it step by step. Just reply and ask.`),

e(26, 'House fellowships: smaller rooms for a growing Church', 'Every group needs an apprentice from day one.', `
People stay in a Church where they are known. Nobody can be known in a crowd.

That is why house fellowships matter. But most fail in the same way: they grow, the leader gets tired, and the group dies. Or they never multiply because nobody else can lead.

The fix is one rule: every group has an apprentice leader from day one.

Here is how to build groups that last and multiply:

1. Start with leaders, not groups. Train three or four faithful people for six weeks before you open a single group.

2. Keep groups between eight and fifteen people. Above fifteen, people hide again.

3. The apprentice leads part of every meeting. When the group reaches fifteen, the apprentice takes half the group and starts a new one with their own apprentice.

4. Use one simple pattern: welcome, prayer, three questions on Sunday's message, and care for one another.

5. Ask for a weekly report in four lines: who came, who was absent, who needs care, any prayer request for the pastor.

That report changes everything. When someone is sick or absent, you know by Monday. You are no longer the only one carrying the whole Church.

"Breaking bread from house to house, did eat their meat with gladness and singleness of heart." (Acts 2:46, KJV)

{{SIG}}

P.S. If you are starting house fellowships for the first time and have questions, just reply and ask. I read every message.`),

e(28, 'Is Church attendance optional?', 'Track names, not numbers.', `
Many pastors tell me members come only when they feel like it.

Pst Ebenezer Amofa from Ghana faced this. He taught his Church a series called "Is Church Attendance Compulsory?" and wrote to me:

"It has improved my church attendance to over 80-100 people in one service with my members' hearts opened to everything I am feeding them with. The material is working."

Teaching is the first half. Here is the second half, the one most Churches skip.

Stop counting heads. Start tracking names.

A headcount tells you 120 people came. It does not tell you that Brother Musa has been absent for three Sundays, or that the Okafor family quietly stopped coming in August.

So set up the three week rule:

1. Each house fellowship leader or department head keeps a simple attendance list of their people.
2. Any member absent two Sundays in a row gets a call. "We missed you. Is everything well?"
3. Any member absent three Sundays is reported to the pastor.

Most people do not leave a Church in one day. They drift for weeks, waiting to see if anyone notices. When nobody calls, they conclude they were never needed.

"Not forsaking the assembling of ourselves together, as the manner of some is." (Hebrews 10:25, KJV)

{{SIG}}

P.S. I have a full teaching material on this called "Is Church Attendance Compulsory?". If you would like to know more about it, just reply and ask.`),

e(30, 'Build a praying team', 'A pastor who prays alone carries a weight God never gave to one man.', `
Many pastors pray alone for their Church. It is a weight God never gave to one man. Moses needed Aaron and Hur to hold up his hands.

But a praying team that is just "everyone who comes to prayer meeting" fades within months. It needs structure like any other department.

1. Invite, do not announce. Personally ask five to ten people who already pray faithfully. A personal invitation tells them this matters.

2. Give each one a watch. Assign each intercessor one day of the week, so the Church is covered every day, not only on prayer night.

3. Give them a written list each month: the Church's programmes, the sick, new converts, workers, the pastor's family and the nation. Vague prayer fades. Specific prayer endures.

4. Cover every service. Two intercessors pray during each Sunday service, for the preaching and for the visitors.

5. Keep a record of answers. Once a month, read out what God has answered. Nothing keeps intercessors going like seeing answers written down.

6. Guard confidentiality. What is shared for prayer stays in prayer. One leak ends people's trust.

"And Aaron and Hur stayed up his hands, the one on the one side, and the other on the other side; and his hands were steady until the going down of the sun." (Exodus 17:12, KJV)

Your strength is not meant to last alone.

{{SIG}}

P.S. Write down the names of the Aaron and Hur in your Church. Then call them this week and thank them.`),

e(32, 'One-to-one mentoring that multiplies', 'I do, you watch. We do. You do, I watch. You do.', `
Jesus preached to crowds, but He built twelve, and most of all three.

Most pastors mentor by talking. Jesus mentored by taking people with Him. That is the difference between information and transformation.

Use the four step pattern Jesus used with His disciples:

1. I do, you watch. Take them with you on a hospital visit or into a leaders' meeting. Afterwards, explain why you did what you did.

2. We do. Next time, they do part of it with you beside them.

3. You do, I watch. They lead. You observe and give feedback privately.

4. You do. They do it alone, and now they take someone with them.

Choose two or three people, not twenty. Choose the faithful and teachable, not only the gifted. Meet once a month and ask the same five questions:

How is your walk with God?
How is your family?
How is your service?
What are you learning?
What will you do before we meet again?

In a year, you will have two or three people who can do what you do. In two years, they will each have their own two or three.

"Be ye followers of me, even as I also am of Christ." (1 Corinthians 11:1, KJV)

Pst Adebayo Kingsley Owoniyi wrote to me: "Your teaching is so deep yet so simple to understand." Good mentoring is the same: simple, steady, and deep.

{{SIG}}

P.S. Write down the names of the two or three people you will start mentoring this month, and pray for them by name.`),

e(34, 'When criticism comes', 'Separate the message from the messenger.', `
Every leader is criticised. Moses was. David was. Paul was. Jesus was.

Most pastors make one of two mistakes. Some defend themselves at once and lose the lesson. Others take every word to heart and lose their peace. Both happen for the same reason: they mix up the message and the messenger.

So use three filters, in this order:

1. Is it true? Even partly? Ask God and one honest friend. Even unfair criticism often holds a grain worth keeping.

2. Is it mine to fix? Some complaints belong to a department head, not the pastor. Send them there.

3. What does the messenger need? Sometimes the criticism is really a cry: "I feel unseen." Meet the need and the criticism often disappears.

Then two rules that protect you:

The 24 hour rule. Never reply to criticism on the day you receive it. Pray first. A quick reply is almost always a defensive one.

The private room rule. Never settle in public what should be discussed privately. Invite the person to talk face to face, and thank them for coming.

When you are wrong, say so simply. Nothing builds trust faster than a pastor who can say, "You are right. I will change that."

"A soft answer turneth away wrath: but grievous words stir up anger." (Proverbs 15:1, KJV)

A Church where honest concerns are welcomed stays healthy. A Church where they are punished stops telling the pastor the truth.

{{SIG}}

P.S. Not every criticism deserves an answer. But every criticism deserves a prayer before you decide what to do with it.`),

e(36, 'Your family is your first congregation', 'Your family should never pay for your structure.', `
Ask a pastor's child what Church cost them, and many will answer in one word: "Daddy." Or "Mummy."

Here is a hard truth. When the structure of a Church is weak, the pastor's family pays for it. Every call comes to the pastor, so dinner is interrupted. Every crisis needs the pastor, so the day off disappears.

So protecting your family is not only a matter of discipline. It is a matter of structure.

Make three agreements with your leaders and announce them:

1. Office hours. Members know when the pastor is available. Outside those hours, only true emergencies come to you, and your leaders know what counts as one.

2. A protected day. One day a week belongs to your family. A named leader handles everything that day.

3. A first responder. Bereavements, hospital admissions and quarrels go first to a trained care leader, who calls you only when needed.

Then three habits at home:

No phone at meals.
Do not discuss Church conflict in front of the children.
Let your children be children, not examples.

"For if a man know not how to rule his own house, how shall he take care of the church of God?" (1 Timothy 3:5, KJV)

When your structure is strong, you can go home.

{{SIG}}

P.S. Put one family time in your diary this week, the same way you would put a Church meeting. Then keep it.`),

e(38, 'Teaching giving without pressure', 'People give where they trust. Build the trust first.', `
Many members give little, not because they do not love God, but because they do not trust how the money is handled. And very often, they have reasons.

Pressure may raise one offering. Trust raises a giving Church for years.

Trust is not a feeling. It is a system members can see. Here is the simplest one:

1. Two people, always. No one person ever handles the offering alone. Not the pastor, not the treasurer.

2. Count immediately, in the same room, by two counters who are not related.

3. Write it down. A count sheet with the date, the service and the total, signed by both counters.

4. Bank it within 24 hours. Money kept at home or in an office drawer creates temptation and suspicion.

5. Report it. A simple monthly summary to the leaders, and a yearly report to the whole Church on how money was used.

Then teach giving as worship, briefly and often, never with shame. And let your leaders lead quietly by example.

Here is what pastors discover: when members can see where money goes, they give more, without being pushed.

"Providing for honest things, not only in the sight of the Lord, but also in the sight of men." (2 Corinthians 8:21, KJV)

{{SIG}}

P.S. If your Church has no written finance procedure yet, my Church Treasurer's Handbook sets it all out. If you would like to know more about it, just reply and ask.`),

e(40, "A simple weekly plan for your Church's online presence", 'One official channel. One owner. One rhythm.', `
Your members are on their phones every day. Your Church speaks to them once a week. Someone else is filling the other six days.

You do not need a media department. You need three things: one channel, one owner and one rhythm.

One channel. Choose one official place, usually a WhatsApp channel or broadcast list. Announce from the pulpit: "If it is not there, it is not official." This ends confusion and rumours at once.

One owner. Name one faithful worker as the owner, with one helper. Not "whoever is free." When everyone owns it, nobody does.

One rhythm:
Monday: one verse and two sentences from Sunday's message.
Wednesday: a reminder of midweek service or house fellowships.
Friday: a short testimony or a photo from Church life, with permission.
Saturday: an invitation to Sunday that members can forward to a friend.

Three rules for the owner:
1. No photos of children or prayer requests without permission.
2. Reply to every message within a day. A question ignored online is a visitor ignored at the door.
3. Never post anything in anger. If in doubt, wait and ask the pastor.

Done steadily for three months, this keeps members connected all week and gives them something simple to share.

{{SIG}}

P.S. If no one manages your Church's WhatsApp channel or page today, choose one faithful worker this week and give them this plan.`),

e(42, 'The first 30 days of a new believer', 'Within 48 hours, every new convert needs a name, not a programme.', `
Many Churches celebrate new converts on Sunday and lose them by the end of the month.

Why? Because we give them a programme when they need a person.

A new believer is like a newborn. A baby is not handed a timetable. A baby is handed to someone. So within 48 hours, every new convert must be given a name: one mature member who becomes their spiritual parent for 30 days.

Here is the 30 day plan:

Day 1: the spiritual parent prays with them and takes their number.
Day 2: a call. "How are you? Any questions about what happened on Sunday?"
Week 1: a visit, or a meeting after service. Start the foundation class.
Weeks 1 to 4: four short lessons: salvation, the Bible and prayer, the Holy Spirit, and the Church and baptism.
Week 3: connect them to a house fellowship.
Day 30: the pastor or a leader reviews with the spiritual parent. Are they attending? Reading? Connected to at least three people?

That last question matters most. A new believer who has three friends in the Church after a month usually stays. One with none usually leaves.

"As newborn babes, desire the sincere milk of the word, that ye may grow thereby." (1 Peter 2:2, KJV)

Pst Caleb T from Ireland uses the New Believers Foundation School together with the bundle and the Church Workers Training. He wrote: "I now understand the importance of what you have put together."

{{SIG}}

P.S. If you would like to know more about the New Believers Foundation School for your new converts, just reply and ask.`),

e(44, "A workers' retreat that renews", 'Workers who serve every Sunday also need to be served.', `
Workers who serve every Sunday rarely get served themselves. After a year, many are running on habit, not on calling.

Brother Sam Ojo, a Church worker, wrote to me after his training:

"My ideas and mentality about the work of God has really changed. I now put more effort in my work and service in Church and I want other Church workers in our ministry to learn these things too."

That is what one good day of training can do.

Plan one workers' retreat every year. One day at your Church is enough. Here is a tested outline:

Morning: worship and prayer. Unhurried. Let workers meet God before they hear any instruction.

Session 1: why we serve. Faithfulness, the vision, and the worker covenant renewed.

Session 2: department reviews. Each team answers three questions: What went well this year? What went wrong? What one thing will we change?

Session 3: practical skills. Each department learns one skill it is missing.

Afternoon: appreciation. Thank workers by name. Recognise long and faithful service.

Close: recommitment and the commissioning of new workers.

The department reviews alone are worth the day. When teams name their own problems, they own the solutions.

{{SIG}}

P.S. If you would like to know more about the Church Workers Training, a ready-made training programme for your workers, just reply and ask.`),

e(46, 'When leaders are changed, the Church follows', 'Three leaders on what happened when their people went through the work.', `
Structure is not paper. A job description in a drawer changes nothing. Structure is people who know exactly what to do, and love doing it.

That is why the most important word in this letter is "going through."

Bishop Dr Lazarus Chukwudi:
"It is a blessing to my church, my leaders are going through the work, their eyes of understanding towards God is open and they now love God and his work."

Prophet Aminaba Solomon, Ghana:
"Words cannot tell how much you are molding me and our Church through the Material."

Pst Joshua Obinna:
"It was truly worth it and I have made a lot of recommendations to other pastors who I feel need to have it."

Here is what they discovered. When leaders have clear roles, written procedures and real training, three things happen. They stop waiting for the pastor. They start correcting problems before the pastor hears about them. And they begin to carry the work with joy instead of fear.

The Efficient Church Structure and System Bundle gives you everything you need to take your leaders through that change: roles, procedures, training and templates in one place:
${BUNDLE}

If the materials do not add value to your ministry after you apply them, you can ask for a refund.

{{SIG}}

P.S. Have a question first? Message us on WhatsApp: +2348062226124. A real person will answer.`, { skip_tag: TAG, buyer_body: `Beloved {{FirstName}},

Structure is not paper. A job description in a drawer changes nothing. Structure is people who know exactly what to do, and love doing it.

Bishop Dr Lazarus Chukwudi wrote to me:
"It is a blessing to my church, my leaders are going through the work, their eyes of understanding towards God is open and they now love God and his work."

Notice the words "going through." He did not keep the materials to himself.

You already have the bundle. This month, choose one leader and go through one material together: the job description for their role, or the procedures for their department. Ask them to teach it to their team within 30 days.

Write that leader's name down today and set a date to start.

${SIG}` }),

e(48, 'When two leaders fall out', 'Write the process down before you need it.', `
Few things hurt a Church like two leaders who will not speak to each other. Soon their departments take sides, and the whole Church feels it.

Here is why it gets worse in most Churches: there is no process. So every conflict ends up on the pastor's desk, and whatever the pastor decides, one side feels the pastor took sides.

Jesus gave us the process in Matthew 18. Write it down for your leaders in four steps:

1. Go privately. The offended person speaks to the other alone, within a week. Not on WhatsApp. Face to face.

2. Take one or two witnesses. If that fails, a respected leader joins them. Not a friend of either side.

3. Bring it to leadership. Only then does it reach the pastor or the leadership team.

4. Agree and follow up. Each person says what they will do differently. Someone checks in two weeks later.

Then two ground rules for every meeting: speak about what happened, never about character; and nobody speaks about it outside the room.

Teach this to every leader before there is a conflict. When a quarrel starts, they will know what to do without calling you.

"I beseech Euodias, and beseech Syntyche, that they be of the same mind in the Lord." (Philippians 4:2, KJV)

Even Paul's teams had conflict. What they had was a way through it.

{{SIG}}

P.S. If your Church has no written process for handling conflict yet, start with these four steps. Write them down and share them with your leaders this month.`),

e(50, 'Thank your workers', 'Specific thanks keeps people serving for years.', `
Faithful workers rarely leave because the work is hard. They leave because nobody noticed.

But "thank you to all our workers" from the pulpit does almost nothing. Everyone hears it, so nobody feels it.

Specific thanks is different. Use this simple formula: name, what they did, and what it made possible.

"Brother Tunde, you stayed after service to fix the sound. Because of you, 300 people heard the word clearly today."

That sentence takes ten seconds. A worker will remember it for years.

Build appreciation into your structure so it does not depend on your mood:

1. One personal message a week. Every Monday, send one worker a specific thank-you on WhatsApp.

2. Notice the hidden workers. Cleaners, counters, sound and media. They rarely hear their names.

3. Keep a birthday list for workers, and have someone send a message from the pastor on the day.

4. Celebrate milestones. Five years of faithful service deserves a public moment.

5. Hold one appreciation service or meal a year. It does not have to be expensive. It has to be sincere.

"I thank my God upon every remembrance of you." (Philippians 1:3, KJV)

Paul thanked people by name in almost every letter. His teams held together for decades.

Pst Chuks Divine wrote: "You are not only a voice to the congregations but also to the clergymen." Your voice of thanks carries that same weight for your workers.

{{SIG}}

P.S. Choose one worker to thank by name this Sunday, using the formula. It costs you nothing, and they will remember it for years.`),

e(52, 'Plan a quarter of sermons at once', 'Saturday night is the most expensive time to prepare a sermon.', `
Many pastors begin Sunday's sermon on Saturday night. It works for a while. But it is the most expensive way to preach.

It costs you sleep. It costs your Church balance, because a sermon written in a hurry feeds the Church what the pastor is feeling that week, not what the Church needs that season. And it costs your team, because the choir, media and house fellowships cannot prepare for a message nobody knows.

So plan one quarter at a time, in one afternoon:

1. Pray: what does this Church need in the next three months? Not what do I want to preach.

2. Look at your scorecard and your calendar. If your Church is weak on discipleship, plan a series on it. If a building project starts in March, teach stewardship in February.

3. Choose one or two series. Write the title and text for every Sunday.

4. Give the plan to your choir leader, media team and house fellowship leaders. Let the whole Church move in one direction.

5. Study two weeks ahead, not two hours ahead.

6. Hold it loosely. When the Holy Spirit redirects, follow. A plan is a servant, not a master.

"Study to shew thyself approved unto God, a workman that needeth not to be ashamed, rightly dividing the word of truth." (2 Timothy 2:15, KJV)

Planned preaching brings depth to your Church and peace to your Saturdays.

{{SIG}}

P.S. Ask two or three of your leaders what they think the Church needs to hear in the next three months. Their answers may surprise you.`),

e(54, 'The visit people never forget', 'In a growing Church, care must be organised or it disappears.', `
Members forget many sermons. They never forget who came when their mother died.

In a small Church, the pastor can visit everyone. In a growing Church, if care is not organised, it simply disappears. The people who fall through the cracks are usually the quiet ones, and they leave quietly too.

Here is a simple care system:

1. A weekly care list. Every Monday, house fellowship leaders and department heads report three things: who is sick, who is bereaved, who is in crisis.

2. A care team. Train four to six mature members to visit with you and, in time, on your behalf. Hospitals, homes, funerals.

3. The 72 hour rule. Every crisis gets a call or visit within three days. Early beats long.

4. A short visit pattern. Listen more than you speak. One short Scripture. Pray. Leave within 30 minutes. Leave peace behind, not tiredness.

5. Follow up grief at one month and three months. That is when the visitors have stopped coming and the loneliness is heaviest.

6. A care record. Who was visited, when, by whom, and what they need next.

"Pure religion and undefiled before God and the Father is this, To visit the fatherless and widows in their affliction." (James 1:27, KJV)

When care is organised, no one is forgotten, and you are not the only one carrying every burden.

{{SIG}}

P.S. If you visit the sick alone today, take two people with you next time. That is how a care team begins.`),

e(56, 'Hold a vision Sunday', 'If your members cannot repeat the vision, it does not exist for them.', `
Ask ten members to tell you your Church's vision in one sentence. If fewer than five can, the vision exists in your heart, but not in your Church.

That is not the members' fault. People need to hear a vision many times, in simple words, before they can carry it.

Hold one vision Sunday a year, usually in January. Prepare it with your leaders first:

1. One sentence. The vision, short enough to remember.

2. Three or four goals for the year. Specific and countable. "Start four new house fellowships" is a goal. "Grow in the Lord" is not.

3. The calendar. Major programmes, outreaches, trainings and retreats, so members can plan around them.

4. Last year's story. Testimonies of what God did. Faith for the future grows from memory of the past.

5. A place for everyone. Show each member how they fit: a department, a fellowship, prayer, giving.

Then repeat it all year. Mention the vision once a month from the pulpit. Put it on the wall. Open leaders' meetings with it.

Here is a test: when a leader proposes something new, ask, "Which of our goals does this serve?" If it serves none, it can wait.

"Write the vision, and make it plain upon tables, that he may run that readeth it." (Habakkuk 2:2, KJV)

A clear vision gives your structure a purpose. Your structure gives your vision a way to happen.

{{SIG}}

P.S. If you cannot say your Church's vision in one sentence, your members cannot say it either. Write it down this week.`),

e(58, 'Ten questions for the end of the quarter', 'One hour every three months keeps a Church from drifting.', `
Churches rarely collapse. They drift. A department grows weak, a leader grows tired, a system stops being used, and nobody notices for a year.

The cure is one hour every three months with your leaders and these ten questions:

1. What did God do among us this quarter that we should thank Him for?
2. How many first timers came, and how many are still attending?
3. How many new workers joined a department?
4. Which department grew stronger, and why?
5. Which department is struggling, and what does it need?
6. Did we keep our calendar, or did we live by urgency?
7. Is the offering still counted by two people and reported every month?
8. What did we write down this quarter, so it no longer lives in one head?
9. Who is being trained to take over an important role?
10. If we took the scorecard today, which root would score highest?

Write the answers. Then choose three actions for the next quarter, each with one owner and one date.

The owner and the date are the whole secret. An action without an owner is a wish.

"Be thou diligent to know the state of thy flocks, and look well to thy herds." (Proverbs 27:23, KJV)

A Church that reviews itself regularly does not drift. It grows on purpose.

{{SIG}}

P.S. Take the scorecard again before this meeting, and ask your leaders to take it too. Your link is in my first letter.`),

e(60, 'What comes next from me', 'From now on: a letter every Monday and Friday.', `
It has been two months since you downloaded 23 Signs Your Church Structure or System Is Broken.

Thank you for reading my letters. Many of you have taken the scorecard, sent it to your leaders, and started fixing your first root. I have read your stories, and I have prayed over many of them.

From now on, I will write to you every Monday and Friday with practical help on Church structure, workers, leadership and growth. Short letters you can use the same week.

Pst Chinedu Uzoma wrote to me: "I have never bought a book that never increased me or my church from you Sir." My prayer is that every letter will increase you in the same way.

Two small requests:

1. If my letters have helped you, pass the book on to a pastor or leader who needs it. Your own sharing link is below.

2. If you ever want to stop receiving my emails, the unsubscribe link is at the bottom of every one. No hard feelings.

Keep building. Your Church is worth it.

{{SIG}}

P.S. Reply and tell me what you would most like me to write about next.`),
];

// Wording changed after the first version went live: [old, new], applied once by fixLetterLines (sequence-upgrade.js).
export const LINE_FIX = [["Their answers come back to you, next to yours. Where you gave a sign 0 and a leader gave it 2, you have found your most important conversation. Very often the pastor is the last person to see what everyone else already sees.", "How you will see their results: each time a leader finishes, I send you an email, and their answers appear on your scorecard page (the first button above), next to yours, with the signs where you see things most differently. Where you gave a sign 0 and a leader gave it 2, you have found your most important conversation. Very often the pastor is the last person to see what everyone else already sees.\n\nThe same page shows your way forward: where to start and your first three steps."], ["The scorecard names it. My next lessons show you how to fix it.", "The scorecard names it. My next lessons show you how to fix it, root by root."], ["It is the Church Structure Scorecard: 23 signs, each scored 0, 1 or 2. It takes about ten minutes and adds up your score for you.", "It is the Church Structure Scorecard: 23 signs, each scored 0, 1 or 2, in about ten minutes."]];
