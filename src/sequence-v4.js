// The first two months after someone confirms (Kevin Ashwe, December 2026).
// Days 0 to 14: one email a day (the Six Roots on days 2 to 12, a practical letter on the days between).
// Days 16 to 60: one email every 2 days. After day 60 Kevin writes newsletters on Mondays and Fridays (Admin > Newsletters).
// Merged into the sequence once by addMonthTwo (sequence-upgrade.js). After that, edit them in Admin > Drip sequence.
// Testimonies are quoted in the giver's own words (Pastor Testimonies master list, December 11, 2026).
const SIG = 'Blessings,\nKevin Ashwe\nThe School of the Local Church';
const BUNDLE = 'https://kevinashwe.selar.com/016120o510';
const TAG = 'bought-church-structure-bundle';
const e = (day, subject, preheader, body, extra = {}) => ({ day, subject, preheader, body: `Beloved {{FirstName}},\n\n${body.trim()}`.replace('{{SIG}}', SIG), skip_tag: null, buyer_subject: null, buyer_body: null, ...extra });

export const MONTH_TWO = [
e(1, 'Ten honest minutes with the scorecard', 'Where your Church really stands, in one number.', `
Yesterday I sent you the book. Today I want to help you get the most out of it.

Turn to the Church Structure Scorecard at the end. It takes about ten minutes.

Here is how to do it well:

1. Do it alone first, with a pen. Score each sign 0, 1 or 2. Do not score the Church you hope for. Score the Church you led last Sunday.

2. Add up each root. The root with the highest subtotal is where you start.

3. Then give a blank copy to two leaders you trust. Ask them to score it on their own. Where your numbers differ, you have found your most important conversation.

Rev. Elisha Nehemiah from Kenya wrote this after going through the book:

"Your manual gave language to silent burdens, clarity to hidden dysfunctions, and courage to confront what has long been tolerated."

That is what the scorecard is for. Not to shame you. To name what you have been carrying.

Tomorrow I start the six roots, beginning with the one that brings every phone call back to you.

{{SIG}}

P.S. Keep your scorecard somewhere safe. Take it again in three months and compare. If any part of it is not clear to you, reply and ask.`),

e(3, "Why Apostle Goma's workers apologised to him", 'What changes when workers understand their calling.', `
Apostle Goma Raphael leads Glory Domain International in Accra, Ghana. He gave his workers a book on faithful service. This is what he wrote to me:

"Reading your book on the faithful church workers has tremendously blessed and transformed my entire workforce. Imagine some of them apologising to me after reading the book, pointing out their wrongs. Every one of them has become easier to lead and be trained."

Notice what changed. He did not shout. He did not threaten. His workers simply understood what faithful service is, and it changed how they served.

Most workers are not rebellious. They were never taught.

Here is something you can do this month:

1. Set aside 20 minutes at your next workers' meeting for teaching, not announcements.

2. Teach three marks of a faithful worker: they are present before the service starts, they finish what they agree to do, and they serve the same way when the Pastor is not watching.

3. Ask each worker to choose one of the three to grow in this month. Check on it at the next meeting.

"Moreover it is required in stewards, that a man be found faithful." (1 Corinthians 4:2, KJV)

Faithfulness can be taught. When it is taught, leading becomes lighter.

{{SIG}}

P.S. I wrote a full book for workers called The Faithful Church Worker. Bishop Benson Egwebe called it "a good book needed by all Pastors who want their members and Church to grow." If you would like to know more about it for your workers, just reply and ask.`),

e(5, 'What to say when you call a first timer', 'A simple script for the call that brings visitors back.', `
In the Root 2 lesson I said every first timer should hear from a named person within 24 to 48 hours.

Many follow-up workers agree, and then freeze on the phone. They do not know what to say.

So here is a simple script. Print it for your follow-up team.

1. Greet and thank. "Good evening, is this Brother John? My name is Grace from Grace Chapel. I am calling to thank you for worshipping with us on Sunday. It was good to have you."

2. Ask, then listen. "How did you find the service?" Then be quiet and listen. Do not defend anything.

3. Offer help. "Is there anything we can pray with you about this week?" Write it down. Pray briefly on the call if they agree.

4. Give one next step. "We have a short class for newcomers after service next Sunday. I would love to sit with you there."

5. Close warmly. "I will look out for you on Sunday. God bless you."

Keep it under five minutes. Warm, not pushy. Then record the call: date, what they shared, and the next step.

Most visitors do not leave because they disliked the Church. They leave because nobody reached out to them by name.

{{SIG}}

P.S. Whoever makes the calls, give them the list of first timers every Monday morning. A name on paper gets called. A name kept in memory gets forgotten.`),

e(7, 'Pastor, who is pastoring you?', 'Sign 21 is where the six roots end up. Here is how to guard your own soul.', `
Every Pastor carries others. Few have someone carrying them.

Sign 21 in the book says: "You Are Exhausted, Disillusioned, and Questioning Your Calling." It is not a separate root. It is where all six roots end up when nothing changes.

So today, a letter about you.

1. Take a real weekly rest. One day, or at least half a day, that is protected. Your phone stays off. Your family knows it is theirs.

2. Find one person you can be honest with. A mentor, an older Pastor, a trusted friend outside your Church. Meet or call once a month.

3. Feed yourself before you feed others. Read the Bible for your own soul, not only for Sunday's sermon.

4. Notice the warning signs early: you dread Sundays, you snap at your family, you have stopped praying except in public.

"And he said unto them, Come ye yourselves apart into a desert place, and rest a while: for there were many coming and going, and they had no leisure so much as to eat." (Mark 6:31, KJV)

Jesus gave His disciples rest while the crowd was still coming.

Pst Felix Idubor wrote to me: "If I had known all these teachings, I wouldn't have made the many mistakes I made." Many of those mistakes are made by tired Pastors.

{{SIG}}

P.S. If you are tired right now, reply with one word: "Tired." I will pray for you by name.`),

e(9, 'From the car park to the closing prayer', 'Walk your Sunday through the eyes of a visitor.', `
This Sunday, try something. Arrive as if you were visiting your Church for the first time.

Start outside. Then walk through each step and ask one question at each point:

1. Outside. Can a stranger tell where to park and which door to use?

2. The door. Is someone there to smile and say "welcome", by name if possible?

3. Seating. Does an usher help people find a seat, or do newcomers wander?

4. Start time. Does the service begin when you said it would?

5. Children. Is it clear where the children go, and is it safe?

6. Announcements. Are they short, clear, and in one place?

7. The message. Would a first timer understand it without Church words they have never heard?

8. The close. Does a visitor know their next step before they leave?

9. After service. Does anyone talk to the newcomer, or do the members only greet each other?

Write down every place where a visitor might feel lost. Fix the top three this month.

"Let all things be done decently and in order." (1 Corinthians 14:40, KJV)

Order is not about being stiff. It is how you show people they were expected.

{{SIG}}

P.S. Do not try to fix all nine steps at once. Pick the weakest one and work on it for a month.`),

e(11, 'Every sermon needs a Monday', 'Preaching that moves people from hearing to doing.', `
Many sermons are enjoyed on Sunday and forgotten by Tuesday.

Not because the preaching was poor, but because nobody knew what to do with it on Monday.

Here is a simple habit for every message you preach:

1. Write the one sentence you want people to remember. If you cannot say it in one sentence, the congregation will not remember it either.

2. Give one clear action. Not five. One. "This week, call one person you have not spoken to in a month."

3. Make it specific. Who, what, and when.

4. Follow it up. Mention it again next Sunday. Ask your departments and house fellowships to talk about it during the week.

5. Share stories. When someone acts on the word, let them share it briefly. Testimony makes the next action easier.

"But be ye doers of the word, and not hearers only, deceiving your own selves." (James 1:22, KJV)

Pastor Demola Atanda wrote to me that teaching basic Bible truths clearly "has helped me in having better relationship with my Church members and it has helped my members too."

Clear teaching changes people. Clear actions help them change faster.

{{SIG}}

P.S. Before you preach, write down the one sentence you want your Church to remember. If you cannot write it, the people will not remember it.`),

e(13, 'What Pastors in five countries told me', 'Real words from Pastors who put structure in place.', `
This week we have walked through the six roots. Today I want you to hear from Pastors who did the work.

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

Different countries. Same problems. Same tools.

Everything in the Six Roots lessons is laid out in full, with organograms, procedures, manuals and over 52 templates, in The Efficient Church Structure and System Bundle:
${BUNDLE}

If the materials do not add value to your ministry after you apply them, you can ask for a refund.

{{SIG}}

P.S. Tomorrow I will answer the questions Pastors ask me most about the bundle.`, { skip_tag: TAG, buyer_body: `Beloved {{FirstName}},

This week we walked through the six roots, and you already have the bundle that goes with them. Today I want you to hear from Pastors who did the work.

From Ireland, Pst Caleb T:
"Having faced challenges with structure, follow-up, workers, retention and sustainable systems, I now understand the importance of what you have put together."

From Nigeria, Pst Joshua Adelana:
"The first book I bought from you is a game changer in my local Church. So I am hungry for more."

What made the difference for them was not owning the materials. It was using them, one department at a time.

So here is my question: which one material from the bundle will you put in front of your leaders this month?

If you have a question about using any of the materials, just reply and ask. I read every message.

${SIG}` }),

e(20, 'Raise more preachers in your Church', 'When only one person can preach, the Church can only go as far as that voice.', `
If you fell sick this Sunday, who would preach?

In many Churches, the honest answer is "nobody I trust." So the Pastor preaches sick, tired and travelling.

Paul did not build that way. He told Timothy to commit the word to faithful men who could teach others also.

Here is a simple way to raise preachers:

1. Spot them. Look for people who are faithful, teachable, and already teaching in small settings: house fellowship, Sunday school, youth.

2. Start small. Let them lead a short devotion, then a midweek message, then a Sunday slot with you present.

3. Prepare together. Ask them to send you their outline a week before. Help them find one clear point and one action.

4. Give honest, kind feedback. One thing that was strong. One thing to improve. Always privately.

5. Keep them under covering. They preach your vision, not their own agenda.

"And the things that thou hast heard of me among many witnesses, the same commit thou to faithful men, who shall be able to teach others also." (2 Timothy 2:2, KJV)

Raising preachers does not reduce your authority. It multiplies your teaching.

{{SIG}}

P.S. If you have a question about starting a preaching class in your Church, just reply and ask. I am happy to help.`),

e(22, "Children's Church: safe, structured, loved", 'The ministry visitors check before they decide to return.', `
Young parents decide whether to return to a Church based on one question: "Was my child safe and happy?"

So children's Church is not a side ministry. It is often the front door.

Here are five things every children's ministry needs:

1. Two adults, always. No worker is ever alone with a child. This protects the children and protects your workers.

2. A check-in and check-out system. A simple register. Children are released only to the parent or guardian who brought them.

3. Screened workers. Know your children's workers well. Agree on who may serve, and keep a record.

4. A simple plan for each Sunday. A Bible story, a memory verse, an activity, and prayer. Prepared before Sunday, not on the spot.

5. A word to parents. At pick-up, tell parents what their child learned, so the lesson continues at home.

"Suffer little children, and forbid them not, to come unto me: for of such is the kingdom of heaven." (Matthew 19:14, KJV)

When children are safe and taught well, families stay, and the next generation is already being built.

{{SIG}}

P.S. If your children's Church has no check-in and check-out system yet, start this Sunday with a simple notebook at the door.`),

e(24, 'Ushers and greeters: the first ten minutes', 'Visitors decide how they feel about your Church before the first song.', `
Pastors who watch closely see it again and again: many visitors decide how they feel about a Church within the first ten minutes. Long before the sermon.

Those ten minutes belong to your ushers and greeters.

Brother Sunny Igwe Augustine, a Church worker, wrote to me: "I have improved in my services in house of God, because of the insight from your writing." Workers improve when someone shows them how.

Train your team on these five habits:

1. Be in place early. Fifteen minutes before the service starts, every usher is at their post.

2. Smile and greet by name where possible. Learn the names of regular members, and ask newcomers for theirs.

3. Seat newcomers well. Not alone at the back, and not pushed to the front. Next to a friendly member if possible.

4. Watch the room. Notice someone who needs water, a seat, a tissue, or help with a child.

5. Hand over. Introduce every first timer to the follow-up team before they leave.

Hold a short ushers' training once a quarter, and thank your ushers publicly. They carry your Church's first impression every week.

{{SIG}}

P.S. Meet your ushers for five minutes before every service. Five minutes of prayer and clear instructions changes the whole service.`),

e(26, 'House fellowships: smaller rooms for a growing Church', 'Big services gather people. Small groups keep them.', `
A Sunday service can hold hundreds. But nobody can be truly known in a crowd.

That is why the early Church met in two ways: in the temple, and from house to house.

People stay in a Church where they are known. Small groups are where they are known.

Here is how to start well:

1. Start with leaders, not groups. Train three or four faithful people before you open any group.

2. Keep groups small. Eight to fifteen people. When a group grows beyond that, plan to multiply it.

3. Keep a simple pattern. Welcome, prayer, a short Bible discussion based on Sunday's message, and care for one another.

4. Connect them to Sunday. The same theme as the sermon keeps the whole Church moving in one direction.

5. Care through the groups. When someone is sick or absent, their group leader knows first.

"And they, continuing daily with one accord in the temple, and breaking bread from house to house, did eat their meat with gladness and singleness of heart." (Acts 2:46, KJV)

Groups also solve a Pastor's problem: you can no longer personally follow up everyone. Through groups, nobody is forgotten.

{{SIG}}

P.S. If you are starting house fellowships for the first time and have questions, just reply and ask. I read every message.`),

e(28, 'Is Church attendance optional?', 'The teaching one Pastor used to fill his services again.', `
Many Pastors tell me the same thing: members come when they feel like it.

Pst Ebenezer Amofa from Ghana faced this. He taught his Church a series on one question: "Is Church Attendance Compulsory?" This is what he wrote to me:

"It has improved my church attendance to over 80-100 people in one service with my members' hearts opened to everything I am feeding them with. The material is working."

He did not scold his members. He taught them.

When people understand why gathering matters, they choose to come.

Here are three truths you can teach this month:

1. Gathering is God's design, not the Pastor's idea. "Not forsaking the assembling of ourselves together, as the manner of some is." (Hebrews 10:25, KJV)

2. Every member is a part of the body. When one is missing, the body is weaker. Your presence encourages someone else.

3. Faithfulness in small things grows a life. Regular worship, the word and fellowship are how believers grow strong.

Teach it with love. Then make your services worth coming to: start on time, keep order, and preach clearly.

{{SIG}}

P.S. I have a full teaching material on this called "Is Church Attendance Compulsory?". If you would like to know more about it, just reply and ask.`),

e(30, 'Build a praying team', 'A Church that prays together carries the Pastor, not only the pulpit.', `
Many Pastors pray alone for their Church. It is a heavy load.

God never meant it to be carried alone. Moses needed Aaron and Hur to hold up his hands.

Here is how to build a praying team:

1. Invite, do not announce. Personally ask people who already pray faithfully. Start with five or ten.

2. Give them a rhythm. For example, one hour every week at the Church, and a short daily prayer at home with a shared list.

3. Give them a list. Your Church's needs, upcoming programs, the sick, new converts, the Pastor's family, and your nation.

4. Protect confidential requests. What is shared for prayer stays in prayer.

5. Share answers. Once a month, tell the team what God has answered. Faith grows when answers are remembered.

6. Cover your services. Ask two or three intercessors to pray during every Sunday service, especially for the preaching and for visitors.

"But Moses' hands were heavy; and they took a stone, and put it under him, and he sat thereon; and Aaron and Hur stayed up his hands." (Exodus 17:12, KJV)

Your strength is not meant to last alone. A praying team holds up your hands.

{{SIG}}

P.S. Write down the names of the Aaron and Hur in your Church. Then call them this week and thank them.`),

e(32, 'One-to-one mentoring that multiplies', 'You cannot pour into everyone. You can pour into a few who pour into others.', `
Jesus preached to crowds. But He invested deeply in twelve, and most of all in three.

Every Pastor needs a few people they are deliberately building.

Here is a simple mentoring plan:

1. Choose two or three. Faithful, available and teachable. Not only the gifted.

2. Meet regularly. Once a month for an hour is enough to start.

3. Use a simple pattern. How is your walk with God? How is your family? How is your service? What are you learning? What will you do before we meet again?

4. Let them watch you. Take them with you on hospital visits, meetings and outreach. Much is caught, not only taught.

5. Ask them to mentor someone else. The goal is not dependence on you. It is multiplication.

"Be ye followers of me, even as I also am of Christ." (1 Corinthians 11:1, KJV)

Pst Adebayo Kingsley Owoniyi wrote to me: "Your teaching is so deep yet so simple to understand." Mentoring works the same way. Keep it simple, keep it steady, and it goes deep.

{{SIG}}

P.S. Write down the names of the two or three people you will start mentoring this month, and pray for them by name.`),

e(34, 'When criticism comes', 'How to listen, learn and stay soft-hearted.', `
Every leader is criticised. Moses was. David was. Paul was. Jesus was.

The question is not whether criticism will come. It is what it will do to your heart.

Here is a way to handle it well:

1. Do not answer at once. Pray first. A quick reply is usually a defensive one.

2. Look for the grain of truth. Even unfair criticism often holds something useful. Ask God to show you.

3. Consider the source. Is this from someone who loves the Church and has walked with you, or from someone who has never served? Weigh it accordingly.

4. Go to the person. If it was said behind your back, invite them to speak with you privately. Thank them for coming.

5. Change what needs changing. When you are wrong, say so simply. It builds more trust than winning the argument.

6. Guard your heart. Do not let criticism make you bitter or suspicious of everyone.

"A soft answer turneth away wrath: but grievous words stir up anger." (Proverbs 15:1, KJV)

A Church where honest concerns are welcomed stays healthy. A Church where they are punished stops telling the Pastor the truth.

{{SIG}}

P.S. Not every criticism deserves an answer. But every criticism deserves a prayer before you decide what to do with it.`),

e(36, 'Your family is your first congregation', 'Win at home before you win the crowd.', `
Many Pastors' children grow up feeling they lost their parents to the Church.

It does not have to be so.

Paul said a leader should rule his own house well first. Your family is your first congregation.

Here are five practical habits:

1. Put family time on the calendar. Treat it like a meeting you cannot miss.

2. Keep the phone away at meals. Your family deserves your attention more than the latest message.

3. Do not Pastor your spouse in public. Discuss Church matters privately, and protect your spouse from Church conflict.

4. Let your children be children. Do not demand they be perfect because they are "the Pastor's children."

5. Pray together at home. Short, simple, and real.

"For if a man know not how to rule his own house, how shall he take care of the church of God?" (1 Timothy 3:5, KJV)

When your structure is weak, everything comes to you, and your family pays the price. When your structure is strong, you can go home.

That is one more reason to build the roots well.

{{SIG}}

P.S. Put one family time in your diary this week, the same way you would put a Church meeting. Then keep it.`),

e(38, 'Teaching giving without pressure', 'Generosity grows from teaching and trust, not guilt.', `
Many members give little, not because they do not love God, but because they were never taught, or they do not trust how money is handled.

Pressure may raise an offering once. Teaching and trust raise a giving Church.

Here is a healthy approach:

1. Teach the heart of giving. Giving is worship and trust in God, not a payment for blessings.

2. Teach regularly, briefly. A short, clear word before the offering, not a long appeal.

3. Be transparent. Give members a simple summary of how money was used: missions, the building, the poor, the work of the ministry.

4. Show the impact. Tell stories: the family the Church helped, the outreach that reached a village.

5. Model it. Let your leaders lead in giving, quietly and faithfully.

6. Never shame anyone. Some members are going through hard seasons.

"Every man according as he purposeth in his heart, so let him give; not grudgingly, or of necessity: for God loveth a cheerful giver." (2 Corinthians 9:7, KJV)

Remember Root 4: two people count, both sign, and leadership receives regular reports. Trust is the soil generosity grows in.

{{SIG}}

P.S. A short report on how offerings are used, even once a year, builds more trust than many appeals.`),

e(40, "A simple weekly plan for your Church's online presence", 'Your WhatsApp and social media can reach people all week.', `
Your Church meets on Sunday. But your members are on their phones every day.

You do not need a big media team. You need a simple, steady plan.

Here is one you can start this week:

1. Monday: a short word of encouragement from Sunday's message. One verse and two sentences.

2. Wednesday: a reminder of the midweek service or house fellowships, with time and place.

3. Friday: a testimony or a photo from Church life, with permission.

4. Saturday: an invitation to Sunday service, easy to forward to friends.

5. Sunday: share the sermon's main point and next step.

A few guidelines:

- Keep one official channel. Announce it from the pulpit. If it is not there, it is not official.
- Assign one person and one helper. Not "whoever is free."
- Protect privacy. No photos of children or prayer requests without permission.
- Reply to messages. A question unanswered online is like a visitor ignored at the door.

Done steadily, this keeps members connected and gives them something simple to share with people who are not yet in Church.

{{SIG}}

P.S. If no one manages your Church's WhatsApp group or page today, choose one faithful worker this week and give them the plan above.`),

e(42, 'The first 30 days of a new believer', 'New converts are like newborn babies: they need care right away.', `
Many Churches celebrate new converts on Sunday and lose them by the end of the month.

A new believer is like a newborn. Newborns are not left alone to find food. They need care right away.

Here is a 30 day plan:

1. Day 1. Record their name and number. A named person welcomes them and prays with them.

2. Week 1. A call or visit. Answer questions. Invite them back.

3. Weeks 1 to 4. A short foundation class: salvation, the Bible, prayer, the Holy Spirit, baptism, and the Church.

4. A friend in the Church. Pair them with a mature member who checks on them weekly.

5. A small group. Connect them to a house fellowship as early as possible.

6. Day 30. Review: Are they attending? Are they reading their Bible? Are they connected to people?

"As newborn babes, desire the sincere milk of the word, that ye may grow thereby." (1 Peter 2:2, KJV)

Pst Caleb T from Ireland, who uses the New Believers Foundation School together with the bundle and the Church Workers Training, wrote: "Having faced challenges with structure, follow-up, workers, retention and sustainable systems, I now understand the importance of what you have put together."

{{SIG}}

P.S. If you would like to know more about the New Believers Foundation School for your new converts, just reply and ask.`),

e(44, "A workers' retreat that renews", 'Once a year, take your workers apart to rest, learn and recommit.', `
Workers who serve every Sunday also need to be served.

Brother Sam Ojo, a Church worker, wrote to me after his training:

"My ideas and mentality about the work of God has really changed. I now put more effort in my work and service in Church and I want other Church workers in our ministry to learn these things too."

That is what good training does. It changes how people see the work.

Plan one workers' retreat a year. It can be one day at the Church. Here is a simple outline:

1. Morning: worship and prayer. Not a rushed opening. Let workers meet God first.

2. A teaching on faithfulness and the vision of your Church. Why we serve, not only how.

3. Department sessions. Each department reviews the year: what went well, what must improve.

4. Practical training. Skills each team needs: ushering, follow-up, media, children, finance.

5. Appreciation. Thank workers by name. Recognise faithful service.

6. Recommitment. Workers recommit for the new year, and new workers are commissioned.

Plan it early, put it on the calendar, and invite every worker personally.

{{SIG}}

P.S. If you would like to know more about the Church Workers Training, a ready-made training programme for your workers, just reply and ask.`),

e(46, 'When leaders are changed, the Church follows', 'Three Pastors on what happened when their leaders went through the work.', `
Structure is not paper. It is people who know what to do, and love doing it.

Listen to what three leaders wrote to me.

Bishop Dr Lazarus Chukwudi:
"It is a blessing to my church, my leaders are going through the work, their eyes of understanding towards God is open and they now love God and his work."

Prophet Aminaba Solomon, Ghana:
"Words cannot tell how much you are molding me and our Church through the Material."

Pst Joshua Obinna:
"It was truly worth it and I have made a lot of recommendations to other Pastors who I feel need to have it."

When leaders are equipped, they stop waiting for the Pastor to do everything, and they start carrying the work with joy.

If you are ready to equip your leaders with clear roles, procedures, training and templates, The Efficient Church Structure and System Bundle has everything in one place:
${BUNDLE}

If the materials do not add value to your ministry after you apply them, you can ask for a refund.

{{SIG}}

P.S. Have a question first? Message us on WhatsApp: +2348062226124. A real person will answer.`, { skip_tag: TAG, buyer_body: `Beloved {{FirstName}},

Structure is not paper. It is people who know what to do, and love doing it.

Bishop Dr Lazarus Chukwudi wrote to me:
"It is a blessing to my church, my leaders are going through the work, their eyes of understanding towards God is open and they now love God and his work."

Notice the words: "my leaders are going through the work." He did not keep the materials to himself.

You already have the bundle. This month, choose one leader and go through one material together: the job description for their role, or the procedures for their department. Then let them teach it to their team.

Write that leader's name down today and set a date to start.

${SIG}` }),

e(48, 'When two leaders fall out', 'How to restore peace before the whole Church takes sides.', `
Few things hurt a Church like two leaders who will not speak to each other. Soon their departments take sides, and the whole Church feels it.

Paul faced this. He wrote to Euodias and Syntyche, two faithful women who disagreed, and asked others to help them.

Here is how to help leaders reconcile:

1. Act early. Small offenses ignored become big wounds.

2. Meet each one privately first. Listen. Do not take sides. Ask what they need from the other.

3. Then bring them together. Pray first. Set ground rules: no interrupting, speak about what happened, not about character.

4. Help them agree on next steps. What will each do differently? How will they work together from now on?

5. Follow up. Check on them in two weeks.

6. Protect the Church. Ask both to keep the matter between themselves and the leaders who helped.

"I beseech Euodias, and beseech Syntyche, that they be of the same mind in the Lord." (Philippians 4:2, KJV)

Remember the conflict process from Root 3. When it is written down and taught, leaders know what to do before you are called in.

{{SIG}}

P.S. If your Church has no written process for handling conflict yet, start with the steps in this letter. Write them down and share them with your leaders.`),

e(50, 'Thank your workers', 'Appreciation costs little and keeps faithful people serving.', `
Many faithful workers do not leave because of hard work. They leave because nobody noticed.

Appreciation is one of the cheapest and strongest tools a Pastor has.

Here are simple ways to thank your workers:

1. Say their names. Thank departments and individuals by name from the pulpit.

2. Send a personal message. A short WhatsApp or text from the Pastor: "Thank you for how you served on Sunday."

3. Notice the hidden workers. The cleaners, the sound team, the counters. They rarely hear thanks.

4. Celebrate milestones. A worker's years of service, a birthday, a new baby.

5. Hold a yearly appreciation service or meal. It does not have to be expensive. It has to be sincere.

6. Pray for them publicly. Let the Church see that their service matters.

"I thank my God upon every remembrance of you." (Philippians 1:3, KJV)

Paul thanked people again and again in his letters. Gratitude kept his teams together.

Pst Chuks Divine wrote: "You are not only a voice to the congregations but also to the clergymen." Your voice of thanks carries the same weight for your workers.

{{SIG}}

P.S. Choose one worker to thank by name this Sunday. It costs you nothing, and they will remember it for years.`),

e(52, 'Plan a quarter of sermons at once', 'Preaching with a plan feeds the Church better and saves you every Saturday night.', `
Many Pastors start preparing Sunday's sermon on Saturday night, or even Sunday morning.

It works for a while. But it wears you out, and it often feeds the Church whatever you happen to be feeling that week.

Try planning one quarter at a time:

1. Pray first. Ask God what your Church needs in the next three months.

2. Choose one or two series. For example, a series on the family, a book of the Bible, or the foundations of faith.

3. Write down the titles and texts for each Sunday.

4. Share the plan. Give it to your choir, media team and house fellowship leaders, so they can prepare with you.

5. Leave room for the Holy Spirit. A plan is a servant, not a master. Change it when God leads.

6. Start early. Begin studying each passage a week or two before you preach it.

"Study to shew thyself approved unto God, a workman that needeth not to be ashamed, rightly dividing the word of truth." (2 Timothy 2:15, KJV)

Planned preaching brings depth and balance to your Church, and peace to your Saturdays.

{{SIG}}

P.S. Ask two or three of your leaders what they think the Church needs to hear in the next three months. Their answers may surprise you.`),

e(54, 'The visit people never forget', 'Pastoral care in hospital, grief and hard times.', `
Members may forget many sermons. They rarely forget who came when they were in hospital, or when they lost someone they loved.

These moments build lifelong trust.

Here is how to make pastoral care work, even in a growing Church:

1. Know who is hurting. Ask house fellowship leaders and departments to report the sick, the bereaved and those in crisis every week.

2. Respond quickly. A visit or call in the first days matters more than a long visit later.

3. Keep visits short and warm. Listen more than you speak. Read a short Scripture. Pray. Leave peace behind.

4. Do not go alone to everything. Train a small care team who visit with you or on your behalf.

5. Follow up after the funeral. Grief is heaviest weeks later, when everyone else has moved on.

6. Keep a care record. Who was visited, when, and what they need next.

"Pure religion and undefiled before God and the Father is this, To visit the fatherless and widows in their affliction." (James 1:27, KJV)

When care is organised, nobody falls through the cracks, and the Pastor is not the only one carrying every burden.

{{SIG}}

P.S. If you visit the sick alone today, take two people with you next time. That is how a visiting team begins.`),

e(56, 'Hold a vision Sunday', 'Once a year, show your Church where you are going together.', `
People will not follow a vision they cannot see.

Many members do not know where their Church is going. Not because the Pastor has no vision, but because it was never clearly shared.

Plan one vision Sunday every year, usually at the start of the year:

1. Pray and plan with your leaders first. Agree on the vision, the theme and three or four priorities for the year.

2. Make it simple. One sentence for the vision. Three or four clear goals.

3. Show the calendar. Major programs, outreaches and trainings for the year.

4. Tell stories. Share what God did last year. Testimonies build faith for the year ahead.

5. Invite people in. Show each member how they can be part of it: a department, a house fellowship, prayer, giving.

6. Repeat it. Mention the vision often during the year. People need to hear it many times.

"Write the vision, and make it plain upon tables, that he may run that readeth it." (Habakkuk 2:2, KJV)

A clear vision gives your structure a purpose. Your structure gives your vision a way to happen.

{{SIG}}

P.S. If you cannot say your Church's vision in one sentence, your members cannot say it either. Write it down this week.`),

e(58, 'Ten questions for the end of the quarter', 'A short review that keeps your Church growing on purpose.', `
Every three months, set aside one quiet hour with your leaders and ask these ten questions:

1. What did God do among us this quarter that we should thank Him for?

2. How many first timers came, and how many are still with us?

3. How many new workers joined a department?

4. Which department grew stronger, and why?

5. Which department is struggling, and what does it need?

6. Did we keep our calendar, or did we live by urgency?

7. Are our offerings counted by two people and reported to leadership?

8. What did we document this quarter, so it no longer lives in one head?

9. Who is being trained to take over important roles?

10. Looking at the scorecard again, which root needs our attention next?

Write down the answers and three actions for the next quarter, each with an owner and a deadline.

"Be thou diligent to know the state of thy flocks, and look well to thy herds." (Proverbs 27:23, KJV)

A Church that reviews itself regularly does not drift. It grows on purpose.

{{SIG}}

P.S. Answer question 2 honestly. It tells you a lot about your Church.`),

e(60, 'What comes next from me', 'From now on: a letter every Monday and Friday.', `
It has been two months since you downloaded 23 Signs Your Church Structure or System Is Broken.

Thank you for reading my letters. Many of you have replied with your scores, your roots and your stories. I have read them, and I have prayed over many of them.

From now on, I will write to you every Monday and Friday with practical help on Church structure, workers, leadership and growth. Short letters you can use the same week.

Pst Chinedu Uzoma wrote to me: "I have never bought a book that never increased me or my church from you Sir." My prayer is that every letter will increase you in the same way.

Two small requests:

1. If my letters are helping you, forward this one to a Pastor or leader who needs it. They can get their own free copy of the book here: https://join.kevinashwe.com

2. If you ever want to stop receiving my emails, the unsubscribe link is at the bottom of every one. No hard feelings.

Keep building. Your Church is worth it.

{{SIG}}

P.S. Reply and tell me what you would most like me to write about next.`),
];

// New days for the emails already in the sequence. The Six Roots move to every second day (2, 4, 6, 8, 10, 12),
// so a practical letter sits between them; the bundle questions and two testimonies follow.
export const NEW_DAYS = [
  [/^Why everything still comes back to you$/i, 2],
  [/^Where are the people who visited last month\?$/i, 4],
  [/^"I did not know\."/i, 6],
  [/^If you were absent tomorrow, who would decide\?$/i, 8],
  [/^Christmas should not surprise you in December$/i, 10],
  [/^If it is not written down, it will not outlive you$/i, 12],
  [/^Questions Pastors ask me about the bundle$/i, 14],
  [/^What Bishop Felix found in his church$/i, 16],
  [/^I.ve been looking for these for years$/i, 18],
];
// These overlap with the new emails and make way. Their text is saved first (ad_settings 'retired_emails'), so nothing is lost.
export const MAKE_WAY = [/start with sign number 1$/i, /what is your biggest challenge\?$/i, /^Write it down this week$/i, /^What comes next from me$/i];
// The Six Roots said "In my next email"; with a letter now in between, it becomes "In my next lesson".
export const NEXT_LINE = [['In my next email:', 'In my next lesson:'], ['In my final email of this series:', 'In the final lesson of this series:']];

// P.S. lines changed after the first version went live. Applied to steps and queued emails that still hold the old line.
export const PS_FIX = [
 [
  "P.S. When you finish, reply with your total score and your highest scoring root. I read every reply.",
  "P.S. Keep your scorecard somewhere safe. Take it again in three months and compare. If any part of it is not clear to you, reply and ask."
 ],
 [
  "If you would like it for your workers, reply with the word WORKER and I will send you the details.",
  "If you would like to know more about it for your workers, just reply and ask."
 ],
 [
  "P.S. Reply and tell me: who in your Church calls first timers today? A named person, or whoever remembers?",
  "P.S. Whoever makes the calls, give them the list of first timers every Monday morning. A name on paper gets called. A name kept in memory gets forgotten."
 ],
 [
  "P.S. Reply and tell me which of the nine steps is weakest in your Church right now.",
  "P.S. Do not try to fix all nine steps at once. Pick the weakest one and work on it for a month."
 ],
 [
  "P.S. Reply with the one sentence you want your Church to remember from your next sermon.",
  "P.S. Before you preach, write down the one sentence you want your Church to remember. If you cannot write it, the people will not remember it."
 ],
 [
  "P.S. Reply with the number of people in your Church you could trust to preach on a Sunday today.",
  "P.S. If you have a question about starting a preaching class in your Church, just reply and ask. I am happy to help."
 ],
 [
  "P.S. Reply and tell me: does your children's Church have a check-in and check-out system yet?",
  "P.S. If your children's Church has no check-in and check-out system yet, start this Sunday with a simple notebook at the door."
 ],
 [
  "P.S. Reply and tell me how many ushers serve in your Church on a normal Sunday.",
  "P.S. Meet your ushers for five minutes before every service. Five minutes of prayer and clear instructions changes the whole service."
 ],
 [
  "P.S. Reply and tell me: does your Church have house fellowships today, or is this new for you?",
  "P.S. If you are starting house fellowships for the first time and have questions, just reply and ask. I read every message."
 ],
 [
  "P.S. If you would like the full teaching material on \"Is Church Attendance Compulsory?\", reply with the word ATTENDANCE and I will send you the details.",
  "P.S. I have a full teaching material on this called \"Is Church Attendance Compulsory?\". If you would like to know more about it, just reply and ask."
 ],
 [
  "P.S. Reply and tell me: who are the Aaron and Hur in your Church?",
  "P.S. Write down the names of the Aaron and Hur in your Church. Then call them this week and thank them."
 ],
 [
  "P.S. Reply and tell me the first names of the two or three people you will start mentoring this month. I will pray for them.",
  "P.S. Write down the names of the two or three people you will start mentoring this month, and pray for them by name."
 ],
 [
  "P.S. Reply and tell me: what is the hardest criticism you have received in ministry? I read every reply, and it stays with me.",
  "P.S. Not every criticism deserves an answer. But every criticism deserves a prayer before you decide what to do with it."
 ],
 [
  "P.S. Reply and tell me one thing you will do for your family this week.",
  "P.S. Put one family time in your diary this week, the same way you would put a Church meeting. Then keep it."
 ],
 [
  "P.S. Reply and tell me: does your Church give members any report on how offerings are used?",
  "P.S. A short report on how offerings are used, even once a year, builds more trust than many appeals."
 ],
 [
  "P.S. Reply and tell me: who manages your Church's WhatsApp group or page today?",
  "P.S. If no one manages your Church's WhatsApp group or page today, choose one faithful worker this week and give them the plan above."
 ],
 [
  "P.S. If you would like the New Believers Foundation School for your new converts, reply with the word FOUNDATION and I will send you the details.",
  "P.S. If you would like to know more about the New Believers Foundation School for your new converts, just reply and ask."
 ],
 [
  "P.S. If you would like a ready-made training programme for your workers, reply with the word TRAINING and I will send you the details of the Church Workers Training.",
  "P.S. If you would like to know more about the Church Workers Training, a ready-made training programme for your workers, just reply and ask."
 ],
 [
  "P.S. Reply and tell me: does your Church have a written process for handling conflict yet?",
  "P.S. If your Church has no written process for handling conflict yet, start with the steps in this letter. Write them down and share them with your leaders."
 ],
 [
  "P.S. Reply and tell me one worker you will thank by name this Sunday.",
  "P.S. Choose one worker to thank by name this Sunday. It costs you nothing, and they will remember it for years."
 ],
 [
  "P.S. Reply and tell me the theme your Church needs most in the next three months.",
  "P.S. Ask two or three of your leaders what they think the Church needs to hear in the next three months. Their answers may surprise you."
 ],
 [
  "P.S. Reply and tell me: who visits the sick in your Church today, you alone or a team?",
  "P.S. If you visit the sick alone today, take two people with you next time. That is how a visiting team begins."
 ],
 [
  "P.S. Reply with your Church's vision in one sentence. I would love to read it.",
  "P.S. If you cannot say your Church's vision in one sentence, your members cannot say it either. Write it down this week."
 ],
 [
  "P.S. Reply and tell me your answer to question 2. It tells you a lot about your Church.",
  "P.S. Answer question 2 honestly. It tells you a lot about your Church."
 ],
 [
  "Reply and tell me. I read every reply.",
  "If you have a question about using any of the materials, just reply and ask. I read every message."
 ],
 [
  "Reply and tell me which leader you chose. I read every reply.",
  "Write that leader's name down today and set a date to start."
 ]
];
