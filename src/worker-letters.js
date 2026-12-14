// Letters for Church Workers, after the first three (roles.js). Weekly-ish for about four months.
// They teach, encourage and answer the questions workers ask: how to follow, serve and honour their Pastor and their local Church.
// Added once to Admin > Sequence > Follow-ups for workers, where Kevin can change any of them.
const SIG = 'Blessings,\nKevin Ashwe\nThe School of the Local Church';
const L = (day, subject, preheader, body) => ({ day, subject, preheader, body: `Beloved {{FirstName}},\n\n${body.trim()}\n\n${SIG}` });

export const WORKER_LETTERS = [
L(13, 'Why does nobody notice what I do?', 'A question many faithful workers carry quietly.', `
A worker once asked me a question many people carry quietly:

"I have served for years. I come early. I stay late. Why does my Pastor not seem to notice me?"

Maybe you have asked the same question.

Here is the truth.

Your Pastor sees more than you think. But your Pastor cannot see everything. In a Church of two hundred people, many good things go unseen every Sunday.

That is why the Bible gives us a different audience.

"And whatsoever ye do, do it heartily, as to the Lord, and not unto men." (Colossians 3:23)

When you serve for applause, you will always feel short-changed.

When you serve for the Lord, nothing is wasted.

This week:

1. Before you serve on Sunday, say a short prayer: "Lord, this is for You."

2. Do one thing well that nobody will see. Arrange the chairs properly. Clean the corner nobody cleans.

3. Thank one other worker for what they do. Be the person who notices.

God sees in secret. And He rewards openly.

From now on I will write to you every week or so, with letters to help you serve well in your local Church. If you have a question about serving, reply and ask. I may answer it in a future letter.

What part of your service do you think nobody sees?`),

L(17, 'What do I do when I do not agree with my Pastor?', 'Disagreement is not rebellion. How you handle it decides which one it becomes.', `
Sooner or later, it will happen.

Your Pastor will make a decision you do not agree with.

A new service time. A change in your department. A leader you would not have chosen.

What do you do?

First, know this. Disagreement is not rebellion.

How you handle it decides which one it becomes.

"Obey them that have the rule over you, and submit yourselves: for they watch for your souls, as they that must give account." (Hebrews 13:17)

Your Pastor carries things you cannot see. Pressures. Counsel. Information that cannot be shared from the pulpit.

Here is how to disagree well:

1. Pray before you speak. Many disagreements shrink in the place of prayer.

2. Speak privately, not publicly. Go to your leader or your Pastor, not to the WhatsApp group.

3. Ask questions before you give opinions. "Pastor, can you help me understand the thinking behind this?"

4. Once a decision is made, support it fully. Do not serve with one hand and complain with the other.

A worker who disagrees honestly and supports faithfully is a treasure to any Pastor.

Is there a decision in your Church you have been struggling to accept?`),

L(21, 'Hold up your Pastor\'s hands', 'The battle was won by the people who held up Moses\' hands.', `
There is a battle in the Bible that was not won by the man with the rod.

It was won by the men who held up his arms.

"But Moses' hands were heavy; and they took a stone, and put it under him, and he sat thereon; and Aaron and Hur stayed up his hands." (Exodus 17:12)

When Moses' hands were up, Israel prevailed. When they came down, Israel was losing.

Your Pastor's hands get heavy too.

Many Pastors are tired in ways they cannot tell the congregation. They carry the burdens of families, finances, sickness and conflict. Sometimes all in one week.

You can be an Aaron or a Hur.

This week:

1. Pray for your Pastor by name every day. Pray for strength, wisdom, health and their family.

2. Lift one small weight. Is there something your Pastor always has to remind people about? Take care of it without being asked.

3. Send a short message of encouragement. Not a request. Just: "Pastor, thank you. I am praying for you."

You may never preach from the pulpit.

But you can help win the battle.

When last did you pray for your Pastor by name?`),

L(26, 'The worker who is always late', 'Arriving early is a quiet sermon.', `
Every Church has them.

The usher who arrives after the first song.

The sound person who comes when the Pastor is already on the altar.

The children's teacher who walks in while the children are running around.

Maybe you are one of them. Maybe you have worked with them.

Lateness looks small. But it says something loud.

It says: "This is not that important to me."

And it puts pressure on everyone else. Someone has to cover for you. Someone has to start without you. Someone has to explain.

Arriving early is a quiet sermon. It says: "This work matters."

Here is how to fix it:

1. Decide your arrival time by the start of your duty, not the start of the service. If service starts at 9, your duty may start at 8:15.

2. Prepare the night before. Iron your clothes. Charge your phone. Know your route.

3. If you cannot make it, tell your leader early. Not five minutes before. The day before.

Faithfulness is often shown in very ordinary ways.

How early do you arrive before your duty starts?`),

L(31, 'Work, family and Church: how do I balance them?', 'Your family is not your enemy, and your Church is not your rival.', `
This is one of the questions workers ask me most:

"Between my job, my family and my service in Church, I am stretched. How do I balance it?"

Let me be honest with you.

God never asked you to destroy your family to build His Church.

"But if any provide not for his own, and specially for those of his own house, he hath denied the faith." (1 Timothy 5:8)

Your family is not your enemy. And your Church is not your rival.

But balance does not happen by accident. It happens by decision.

Here are four steps:

1. Write down every commitment you have in a normal week. Work, Church, family, rest. Look at it honestly.

2. Talk to your spouse or family about your service. Let them help you decide what is healthy.

3. Talk to your leader before you burn out, not after. Say: "This is what I can give in this season."

4. Protect one day of rest. You are not a machine.

Some seasons will ask more of you. Others will ask less. That is normal.

What matters is that you serve with joy, not resentment.

Which part of your life is getting the least of you right now?`),

L(38, 'When another worker offends you', 'The fastest way to destroy a department is not the devil. It is offence.', `
The fastest way to destroy a department is not a big attack.

It is a small offence that nobody deals with.

A sharp word in the vestry. Someone took your place on the roster. Someone spoke about you to the leader.

And slowly, the department divides. People stop greeting. Others take sides.

Jesus gave us a simple path:

"Moreover if thy brother shall trespass against thee, go and tell him his fault between thee and him alone." (Matthew 18:15)

Notice the order.

Go to them. Not about them.

Here is how:

1. Wait until your anger has cooled. Do not speak in the heat of the moment.

2. Go to the person privately. Say what happened and how it affected you. "When you said this, I felt this."

3. Listen. You may find out something you did not know.

4. If it cannot be settled, then involve your leader. Not the whole department.

A department where offences are settled quickly is a department that will last.

Is there someone you need to talk to this week?`),

L(45, 'Correction is not rejection', 'The worker who can be corrected is the worker who will grow.', `
Nobody enjoys being corrected.

Especially in front of others. Especially when you were trying your best.

But here is something I have seen many times.

The worker who can be corrected is the worker who will grow.

The worker who cannot be corrected stays the same, or leaves.

"Whoso loveth instruction loveth knowledge: but he that hateth reproof is brutish." (Proverbs 12:1)

When your leader corrects you, they are not saying, "You are useless."

They are saying, "You can do better, and I care enough to tell you."

Here is how to receive correction well:

1. Listen fully before you defend yourself.

2. Say thank you, even when it hurts. "Thank you for telling me."

3. Ask: "What would you like me to do differently next time?"

4. Show the change. Correction received is good. Correction applied is better.

If your leader has to correct you less over time, you are growing.

How do you usually respond when you are corrected?`),

L(52, 'Should I leave my Church?', 'An honest letter about a hard question.', `
Some of you are asking this question quietly.

"Should I leave my Church?"

Maybe you feel unseen. Maybe there has been conflict. Maybe you feel you have stopped growing.

I will not answer for you. But let me help you think.

There are wrong reasons to leave:

You were offended and never talked about it.
You were corrected and did not like it.
You want a bigger platform somewhere else.
Someone else is leaving and asked you to come along.

And there are times when leaving may be right:

God has clearly led you, and your leaders know it.
You have relocated.
There is serious, unrepented sin in the leadership and it has been raised properly.

Before you decide anything:

1. Pray, and give God time to speak. Do not decide in a week of hurt.

2. Talk to your Pastor or leader honestly. Many problems are solved by one conversation.

3. If you must leave, leave well. Say goodbye. Hand over your duties. Do not take people with you.

How you leave a Church follows you to the next one.

If this letter speaks to your situation, reply and tell me. I will pray for you.`),

L(59, 'Serving tired', 'Even Elijah needed food and sleep before God could speak to him again.', `
There is a kind of tiredness sleep alone does not fix.

You still serve. But the joy is gone. You do it because you must.

If that is you, you are not the first.

After a great victory, Elijah sat under a tree and asked to die.

What did God do?

He did not rebuke him. He let him sleep. Then an angel woke him and said:

"Arise and eat; because the journey is too great for thee." (1 Kings 19:7)

Sometimes the most spiritual thing you can do is rest.

Here is what to do if you are serving tired:

1. Be honest with your leader. Say, "I am worn out. I need a lighter season."

2. Train someone to share your load. One person should never carry a department alone.

3. Take a break that is planned, not a disappearance. Agree on the dates and come back.

4. Go back to your first love. Why did you start serving? Remember that day.

A rested worker serves longer than a burnt-out hero.

On a scale of one to ten, how tired are you right now?`),

L(66, 'Your gift opens the door. Your character keeps you inside.', 'Talent brings you to the platform. Character decides how long you stay.', `
Some workers are very gifted.

They sing beautifully. They organise well. They speak with confidence.

But talent is not enough.

Your gift opens the door. Your character keeps you inside.

Many gifted people have been removed from ministry. Not because they lost their gift. Because their character could not carry it.

When Paul listed what leaders should be, he spoke mostly about character, not talent: faithful, sober, of good behaviour, not quarrelsome, not greedy, ruling his own house well. (1 Timothy 3)

Here is what character looks like in a worker:

You keep your word, even when it costs you.
You speak the same way behind people's backs as to their faces.
You handle money and Church property honestly.
You treat the cleaner with the same respect as the Pastor.

This week, ask yourself one question:

"If my Pastor saw everything I do when nobody is watching, would they trust me more or less?"

Which part of your character do you most want God to work on?`),

L(73, 'Train someone to take your place', 'Training others does not make you less important. It makes the work last.', `
Some workers are afraid to train others.

"If I teach them everything, what will I be needed for?"

But think about it.

If the whole department stops when you travel, you have not built a department. You have built a dependency.

Paul told Timothy:

"And the things that thou hast heard of me among many witnesses, the same commit thou to faithful men, who shall be able to teach others also." (2 Timothy 2:2)

That is four generations in one verse. Paul, Timothy, faithful men, others.

Training someone does not make you less important.

It makes the work last.

Here is how to begin:

1. Choose one person who is faithful and willing.

2. Let them watch you do the work. Explain why you do it, not just how.

3. Let them do it while you watch. Correct gently.

4. Let them do it alone. Be available if they need you.

The best compliment a worker can get is: "Even when they are not here, everything runs well."

Who could you start training this month?`),

L(80, 'How to talk to your Pastor about a problem', 'The right words at the right time can change everything.', `
Every worker sees problems.

Chairs that are always broken. Visitors who are never followed up. A process that wastes everyone's time.

The question is not whether you see problems.

The question is how you bring them.

Some workers bring problems in a way that makes their Pastor defensive. Others bring them in a way that makes their Pastor grateful.

Here is the difference:

1. Choose the right time. Not two minutes before service. Not when your Pastor is exhausted after a long Sunday. Ask, "Pastor, when can I see you for ten minutes?"

2. Start with honour. "Pastor, I love what God is doing here. I noticed something I think could help."

3. Bring a suggestion, not just a complaint. "The visitors' cards are not being followed up. Could I help call them every Monday?"

4. Put it in writing if it is detailed. A short, clear note helps your Pastor think about it later.

5. Accept the answer. Your Pastor may say yes, no or not now. Trust the process.

"A word fitly spoken is like apples of gold in pictures of silver." (Proverbs 25:11)

What problem in your Church do you think you could help solve?`),

L(87, 'Faithful in little', 'God promotes the person who is faithful with the small things.', `
Nobody wants to be in charge of the toilets.

Or the car park in the rain.

Or the children's Church on the Sunday of a big programme.

But Jesus said something that changes how we see small assignments:

"He that is faithful in that which is least is faithful also in much." (Luke 16:10)

God watches how you handle small things before He gives you bigger ones.

David was faithful with a few sheep before he was given a nation.

Joseph was faithful in Potiphar's house and in prison before he was given Egypt.

Your small assignment is not small to God.

This week:

1. Do your smallest duty as if your Pastor were watching. Better still, as if Jesus were.

2. Finish what you start. Do not leave half-done work for others.

3. Stop measuring your importance by your position. Measure it by your faithfulness.

Promotion comes from the Lord. Faithfulness is your part.

What is the smallest thing you do in Church, and how can you do it better this week?`),

L(94, 'Guard the name of your Church', 'What you say outside the Church building is also service.', `
Your service does not end when you leave the Church building.

What you say about your Church at work, at home and on social media is also service.

Or damage.

I have seen Churches suffer more from their own members' words than from any outside attack.

A complaint posted in anger. A private matter shared in a WhatsApp group. A joke about the Pastor at a family party.

"Death and life are in the power of the tongue." (Proverbs 18:21)

Here is how to guard the name of your Church:

1. Never discuss Church problems in public spaces, online or offline. Take them to the right person.

2. Do not forward messages about your Church or your Pastor that you have not confirmed.

3. Speak well of your Church when you can. Invite people. Tell what God is doing.

4. If someone speaks badly of your Pastor in front of you, do not join in. Say kindly, "Have you spoken to Pastor about this?"

Your local Church is not perfect. But it is the family God has given you.

Protect it.

Have you ever regretted something you said about your Church?`),

L(101, 'From worker to leader: what Pastors look for', 'Many workers want to lead. Few know what their Pastor is looking for.', `
Many workers want to become leaders.

Few know what their Pastor is actually looking for.

It is usually not the most talented person. It is not always the one who has been there longest.

Here is what most Pastors look for when they choose leaders:

Reliability. You do what you say. You come when you are expected.

Initiative. You see what needs doing and do it without being asked.

People skills. Others want to work with you, not around you.

Teachability. You can be corrected and you grow from it.

Loyalty. You support the vision, even when it is hard.

Notice what is not on the list: a title, a loud voice, or how much you give.

"For promotion cometh neither from the east, nor from the west, nor from the south. But God is the judge: he putteth down one, and setteth up another." (Psalm 75:6-7)

If you want to grow in leadership, start by growing in these five things where you are.

And if you want structured training, our Church Workers Academy teaches Church workers and leaders on their phones: https://kevinashwe.com/training

Which of these five is your strongest? Which is your weakest?`),

L(108, 'When you are moved or asked to step down', 'Your worth is not in your position.', `
It can feel like a slap.

Your leader tells you: "We are moving you to another department."

Or: "We want you to step down for a season."

Maybe you understand why. Maybe you do not.

Either way, it hurts.

But here is the truth that will keep you steady:

Your worth is not in your position.

You belonged to God before you had a role. You will belong to Him after.

Saul held on to his throne when God had moved on. It destroyed him.

John the Baptist saw people leave him for Jesus and said:

"He must increase, but I must decrease." (John 3:30)

Here is how to handle it well:

1. Ask for the reason, calmly. "Please help me understand so I can grow."

2. Do not take it out on the person who replaces you. Help them succeed.

3. Serve fully in your new place, even if it feels smaller.

4. Give it time. Many people later see that the move was God's hand.

How you respond to a step down often prepares you for a step up.

Have you ever been moved from a role you loved? What did you learn?`),

L(115, 'Every worker is a welcome team', 'Visitors decide in the first few minutes. You are part of those minutes.', `
Visitors decide quickly.

Often before the sermon. Sometimes before the first song.

They notice:

Who greeted them, and who walked past.
Whether the toilet was clean.
Whether their children were received with joy.
Whether anyone remembered their name.

That is why every worker is part of the welcome team. Not only the ushers.

The sound person who smiles at a stranger. The choir member who greets a visitor after service. The protocol officer who helps an elderly woman to her seat.

"Be not forgetful to entertain strangers: for thereby some have entertained angels unawares." (Hebrews 13:2)

This Sunday:

1. Look for one face you do not know. Greet them by name if you can.

2. Introduce them to one other person.

3. If they leave contact details, make sure the follow-up team gets them.

People rarely stay in a Church because of the building.

They stay because someone made them feel they belong.

When last did you welcome a visitor yourself?`),

L(122, 'Thank you for serving', 'A letter to say thank you, and to look ahead.', `
It has been some months since you first downloaded 23 Signs Your Church Structure or System Is Broken.

I want to stop and say something simple.

Thank you for serving.

Thank you for the early mornings. The late evenings. The Sundays you served when you would have preferred to sit.

Thank you for the times nobody noticed.

Heaven noticed.

"For God is not unrighteous to forget your work and labour of love, which ye have shewed toward his name, in that ye have ministered to the saints, and do minister." (Hebrews 6:10)

Your local Church stands because people like you keep showing up.

As you go into the next season:

1. Renew your commitment. Tell God, "I am still available."

2. Keep growing. Read. Learn. Ask questions. If you want structured training, see https://kevinashwe.com/training

3. Keep honouring your Pastor. Your faithfulness makes their work lighter.

I will keep writing to you from time to time.

Reply and tell me one thing God has taught you through serving this year. I read every reply.`),
];
