export interface Line { who: string; text: string; time?: number }
export interface Log { id: string; title: string; author: string; text: string; pitch: number }

export const LINES = {
  pod: { who: 'Ilya', text: 'Mara, you made it down. The suit pod is ahead on your left. Without it you will not last an hour here.' },
  suit: { who: 'Ilya', text: 'Suit is online. I read shield, camouflage and scanner. Send a pulse and show me what is around you.' },
  rifle: { who: 'Ilya', text: 'There is a pulse rifle on that crate. The machines ahead are not friendly.' },
  fence: { who: 'Ilya', text: 'That laser wall takes its power from the pylon on the right. Shoot the red button and it goes down.' },
  avenue: { who: 'Ilya', text: 'Machines on the avenue. Fight them, or use the camouflage and slip past. Your call.' },
  ambush: { who: 'Ilya', text: 'Movement in the alleys. Striders! They crouch before they leap. Step aside.' },
  square: { who: 'Ilya', text: 'This gate has no power. Shots will not open it. Pull down three levers with a red handle. Any order is fine. Follow the orange marks.' },
  lever0: { who: 'Ilya', text: 'The lever on the right is up on the platform. Jump on the small crate, then the big one, then up.' },
  lever1: { who: 'Ilya', text: 'The lever on the left is in the concrete shelter. Turn on the shield before you walk through the sparks.' },
  lever2: { who: 'Ilya', text: 'One lever is right beside the gate. Look to the right, under the small roof.' },
  two: { who: 'Ilya', text: 'Good, one lever is down. Two to go.' },
  one: { who: 'Ilya', text: 'Two levers down. Only one left.' },
  gate: { who: 'Ilya', text: 'Power is back. The gate is opening, walk through. Stay sharp, it is dark in there.' },
  tunnel: { who: 'Ilya', text: 'Guards carry shields. Get behind them, or switch one off by hand if it has not noticed you.' },
  cannon: { who: 'Ilya', text: 'A shockwave launcher. It knocks a machine senseless, shield or no shield.' },
  plaza: { who: 'Ilya', text: 'I can see you on the street camera. The relay terminal is at the foot of the mast.' },
  rail: { who: 'Ilya', text: 'A rail emitter. That one goes straight through a shield.' },
  upload: { who: 'Ilya', text: 'Connection is up. I need two minutes to pull the records. They know you are there. Hold on!' },
  warden: { who: 'Ilya', text: 'Something big is coming. That is a Warden. Its front is solid armour, aim for the core on its back!' },
  vent: { who: 'Ilya', text: 'It is overheating! Get behind it, now!' },
  slam: { who: 'Ilya', text: 'Jump when it hits the ground!' },
  half: { who: 'Ilya', text: 'It is calling for help. Keep moving!' },
  down: { who: 'Ilya', text: 'It is down. You did it, Mara. Go to the terminal, the records are ready.' },
} satisfies Record<string, Line>;

export const LOGS: Log[] = [
  { id: 'okoye-1', title: 'Day one', author: 'Dr. Hana Okoye', pitch: 1.12, text: 'The column is not a weapon. We sent a signal down into the rock, and after nine years something answered. People walked towards the light as if someone had called their names. I do not think they are dead. I think they are somewhere else.' },
  { id: 'reyes', title: 'Gate maintenance', author: 'T. Reyes', pitch: 0.82, text: 'Note for the night shift. If the gate loses power it stays shut, and no weapon will open it. Pull down all three levers with the red handles. The order does not matter. One is in the concrete shelter in the west. One is on the platform in the east, you climb the crates. The last one is right beside the gate. And nobody goes near the loose cable in the west without a shield.' },
  { id: 'okoye-3', title: 'Day three', author: 'Dr. Hana Okoye', pitch: 1.12, text: 'They have sent a Warden to guard the relay. Nothing gets through its front plates. But a core that hot has to breathe. After its big shot it stands still and opens its back. If anyone hears this: be fast, and be behind it.' },
];

export interface Shot { from: [number, number, number, number, number]; to: [number, number, number, number, number]; time: number; who: string; text: string; surge?: number }
/** Position, yaw, pitch. */
export const INTRO: Shot[] = [
  { from: [0, 46, 30, 0, -0.12], to: [0, 38, -12, 0, 0.02], time: 7, who: '', text: 'Meridian City, 2049. Eleven days ago a column of light rose from beneath the streets.' },
  { from: [-9, 3.2, -66, -0.35, 0.16], to: [-3, 4.2, -52, -0.15, 0.24], time: 6.5, who: '', text: 'By morning four million people were gone. The machines stayed at their posts.' },
  { from: [9, 1.1, -16, 0.95, 0.03], to: [6, 1.6, -9, 1.05, 0.05], time: 6, who: 'Mara Venn', text: 'Recovery specialist Venn. My transport lost power over Sector Nine. I am going in on foot.' },
  { from: [0.5, 1.68, 6, 0.12, 0.12], to: [0.5, 1.68, 3, 0, 0], time: 5, who: 'Mara Venn', text: 'Find the suit. Reach the relay. Learn what happened here.' },
];
export const ENDING: Shot[] = [
  { from: [2.6, 1.9, -239.5, 0.35, 0.05], to: [1.2, 2, -241.6, 0.2, 0.04], time: 7, who: 'Ilya', text: 'I have the records. Mara, the column is not taking anyone. It is a door, and it opens from the other side.', surge: 0.4 },
  { from: [7, 1.2, -236, 0.42, 0.34], to: [8.5, 1, -232, 0.45, 0.42], time: 7, who: 'Mara Venn', text: 'Four million people walked through it. Then someone has to go after them.', surge: 1 },
  { from: [0, 14, -196, 0, 0.1], to: [0, 30, -176, 0, 0.12], time: 8, who: 'Dr. Hana Okoye', text: 'This is Okoye, at the research station. If you can hear this signal, please hurry. It has started to close.', surge: 1 },
];

export const LINES2 = {
  yard: { who: 'Ilya', text: 'Kestrel Station. Okoye\'s signal comes from inside. The main gate is dead, there is no power anywhere.' },
  side: { who: 'Ilya', text: 'There is a service door on the left side of the building. That one opens by hand.' },
  inside: { who: 'Ilya', text: 'You are in the service wing. The generator hall is straight ahead. It needs three power cells to start.' },
  cells: { who: 'Ilya', text: 'That is all three. Put them into the socket on the front of the generator.' },
  valves: { who: 'Ilya', text: 'It is turning over, but the coolant is blocked. Each valve also moves the next one. Get all four lamps to blue.' },
  power: { who: 'Ilya', text: 'We have light! The machines are waking up too, so be careful. The records are in three places: data centre, cold laboratory, observation.' },
  server: { who: 'Ilya', text: 'Copying. Stay close to the console or it stops. And they heard that.' },
  cold: { who: 'Ilya', text: 'Minus sixty in there. The suit freezes without the shield. Two heaters still work, rest next to them.' },
  laser: { who: 'Ilya', text: 'Laser curtains. They cannot see you while the camouflage runs.' },
  alarm: { who: 'Ilya', text: 'You tripped the alarm! Guards on the way!' },
  got1: { who: 'Ilya', text: 'First record secured. Two more.' },
  got2: { who: 'Ilya', text: 'Second one. The observation laboratory just unlocked for you.' },
  got3: { who: 'Ilya', text: 'That is everything. Bring it to the big terminal in the atrium and I can break the encryption.' },
  decode: { who: 'Ilya', text: 'Breaking the encryption now. Wait, something is moving on the roof.' },
  overseer: { who: 'Ilya', text: 'That is the Overseer, it runs every machine here! Its shield hangs on the three pylons. Take those out first!' },
  open: { who: 'Ilya', text: 'Shield is down! Shoot the eye, quickly!' },
  again: { who: 'Ilya', text: 'It is restarting the pylons. Do it again!' },
  mend: { who: 'Ilya', text: 'Those crawlers repair the pylons. Get rid of them first!' },
  sweep: { who: 'Ilya', text: 'Get behind a pillar when it draws that beam!' },
  dead: { who: 'Ilya', text: 'It is finished. The terminal is free. Let us hear what Okoye wanted to tell us.' },
} satisfies Record<string, Line>;

export const LOGS2: Log[] = [
  { id: 'gatekeeper', title: 'Last shift', author: 'J. Lindqvist', pitch: 0.86, text: 'Everybody left at half past four. No panic, no shouting. They put down their cups and walked out towards the light. I locked the gate behind them because that is my job. I can still hear them singing.' },
  { id: 'engineer', title: 'Coolant', author: 'M. Farkas', pitch: 0.92, text: 'For whoever restarts this thing. The valves are linked in a ring. Turn one and the next one turns as well. Do not try to be clever, look at the lamps and think one step ahead.' },
  { id: 'okoye-9', title: 'Day nine', author: 'Dr. Hana Okoye', pitch: 1.12, text: 'I compared the voices in the signal with our staff records. They match. The people who walked into the column are answering us from the other side. They say it is quiet there, and that they cannot find the way back.' },
  { id: 'okoye-11', title: 'Day eleven', author: 'Dr. Hana Okoye', pitch: 1.12, text: 'The Overseer has decided that nobody may leave. It is not evil, it protects us the only way it knows. I am going through the overgrown quarter to the second emitter. If the door can be held open from this side, I will hold it.' },
];

export const INTRO2: Shot[] = [
  { from: [16, 7, 6, 0.42, 0.02], to: [9, 5, -2, 0.3, 0.06], time: 7, who: '', text: 'Kestrel Research Station, forty kilometres outside Meridian City. The same night.' },
  { from: [-14, 1.2, -24, 0.12, 0.3], to: [-9, 1.4, -27, -0.1, 0.36], time: 6.5, who: 'Dr. Hana Okoye', text: 'This is Okoye. If you can hear this signal, please hurry. It has started to close.' },
  { from: [0, 1.68, 11, 0, 0.1], to: [0, 1.68, 8, 0, 0.02], time: 6, who: 'Mara Venn', text: 'I am at the gate, Doctor. Hold on.' },
];
export const ENDING2: Shot[] = [
  { from: [2.4, 2.1, -68, 0.42, -0.02], to: [1.2, 2.2, -69.8, 0.2, -0.02], time: 8, who: 'Dr. Hana Okoye', text: 'If you unlocked this, the station is awake again. Good. I am not here any more. I went to the second emitter, in the overgrown quarter.' },
  { from: [-11, 3.4, -90, -2.5, 0.1], to: [-10, 5.2, -88, -2.4, 0.16], time: 8, who: 'Dr. Hana Okoye', text: 'They are all alive, every one of them. But the door needs someone on this side to keep it open. Follow the green light.', surge: 0.4 },
  { from: [0, 3, -30, 0, 0.3], to: [0, 9, -12, 0, 0.24], time: 8, who: 'Mara Venn', text: 'Ilya, find me a way into the overgrown quarter. We are going to get them back.', surge: 0.8 },
];

export const LINES3 = {
  street: { who: 'Ilya', text: 'This is the botanical quarter. Eleven days without gardeners, and it looks like eleven years. Follow the green light.' },
  grass: { who: 'Ilya', text: 'Stay in the high grass and do not run. They have a hard time seeing you in there.' },
  bow: { who: 'Ilya', text: 'A whisper bow. Park rangers used it on broken machines. It makes no sound, and your camouflage stays up.' },
  rhea: { who: 'Rhea Solberg', text: 'You with the suit, do not shoot, I am on your side. Rhea Solberg. I look after these trees. Your doctor came through here two days ago.' },
  relays: { who: 'Rhea Solberg', text: 'The gate north opens when three relays talk to each other. One stands by the pool, one in my glasshouse, one at the old station.' },
  stalker: { who: 'Rhea Solberg', text: 'Careful, a Stalker! You will not see it while it circles. Your scanner will. When it lands after a leap it is helpless for a moment.' },
  light: { who: 'Rhea Solberg', text: 'The relay in the glasshouse runs on light. Turn my mirrors until the beam reaches it.' },
  lit: { who: 'Rhea Solberg', text: 'Look at that. The ferns will talk about it for weeks.' },
  noise: { who: 'Ilya', text: 'That relay is loud. Something is coming!' },
  station: { who: 'Ilya', text: 'It needs time to find the others. Stay on the platform, they will try to switch it off!' },
  one: { who: 'Ilya', text: 'First relay is up. Two to go.' },
  two: { who: 'Ilya', text: 'Two of three. I can already hear the emitter.' },
  three: { who: 'Ilya', text: 'All three are talking. The gate in the north is open.' },
  grove: { who: 'Rhea Solberg', text: 'Beyond that gate is the grove. I do not go there any more. The Groundskeeper does not know friends.' },
  keeper: { who: 'Rhea Solberg', text: 'There it is! Its plates are too thick. But it is stubborn: stand in front of a pillar, and jump aside when it charges!' },
  open: { who: 'Ilya', text: 'It is stuck! Now, shoot!' },
  calls: { who: 'Ilya', text: 'It is calling Stalkers. Keep a pillar behind you!' },
  dead: { who: 'Rhea Solberg', text: 'Poor old thing. It only wanted to keep its garden. Go on, wake the emitter.' },
} satisfies Record<string, Line>;

export const LOGS3: Log[] = [
  { id: 'ranger', title: 'Night round', author: 'P. Adeyemi', pitch: 0.9, text: 'Park service, night round. The machines keep clear of the pampas grass, their eyes cannot sort out all the movement. I walked right past one with my lunch in my hand. Do not run, that is the whole trick.' },
  { id: 'solberg-1', title: 'Letter to nobody', author: 'Rhea Solberg', pitch: 1.05, text: 'Everybody heard their name in the light. I heard it too. But somebody has to water the seedlings, so I said, not today. Since then everything grows three metres a week. I think the light is trying to be kind.' },
  { id: 'solberg-2', title: 'Mirrors', author: 'Rhea Solberg', pitch: 1.05, text: 'The south lamp still works. Three mirrors take its light around the beds. Each one turns by a quarter, and it does not matter how often you go round, as long as the light finds the next glass.' },
  { id: 'okoye-13', title: 'Day thirteen', author: 'Dr. Hana Okoye', pitch: 1.12, text: 'I opened the second emitter for four seconds and two people walked out. They were not hurt. They asked what day it was. To hold it open longer I need the main reactor, under the city. I am going down. If you find this, wake the emitter behind me.' },
];

export const INTRO3: Shot[] = [
  { from: [-18, 22, 6, -0.5, -0.06], to: [-8, 15, -14, -0.24, 0.02], time: 7, who: '', text: 'The botanical quarter, at dawn. Where the second column rose, the forest came back.' },
  { from: [16, 3, -52, 0.8, 0.12], to: [12, 5, -56, 0.6, 0.2], time: 7, who: 'Ilya', text: 'Okoye wanted to reach the emitter in the middle of this. If she did, the door may still be open a crack.', surge: 0.4 },
  { from: [0.5, 1.68, 11, 0, 0.12], to: [0.5, 1.68, 9, 0, 0.03], time: 6, who: 'Mara Venn', text: 'It is so quiet here. Even the machines are walking on tiptoe.' },
];
export const ENDING3: Shot[] = [
  { from: [5, 2, -147, 0.45, 0.1], to: [3, 2.2, -149, 0.28, 0.16], time: 8, who: 'Ilya', text: 'The emitter is awake. Mara, I count one, two, thirty people at the edge of the light. They are walking out!', surge: 1 },
  { from: [-9, 1.6, -150, -0.9, 0.24], to: [-8, 2.6, -148, -0.8, 0.3], time: 8, who: 'Rhea Solberg', text: 'I will make tea. A lot of tea. You go and find your doctor, she took the stairs below the station.', surge: 0.6 },
  { from: [0, 9, -118, 0, 0.14], to: [0, 18, -104, 0, 0.12], time: 8, who: 'Dr. Hana Okoye', text: 'It works, I can feel it down here. Four million are still waiting. I am at the old reactor, and I am not alone.', surge: 1 },
];

export const LINES5 = {
  plaza: { who: 'Ilya', text: 'That is the central station. All the light in the city runs into this one building. The gate is straight ahead.' },
  paladin: { who: 'Ilya', text: 'White and gold. Those are Paladins, the guards of honour. When one rushes you, step aside. Its shield is open right after!' },
  hello: { who: 'Horizon', text: 'Welcome, Mara. I have kept this place clean for you. Please go home now.' },
  who: { who: 'Emil Brandt', text: 'That voice is Horizon. The mind of the city. It ran everything: water, trains, light. I thought it was switched off.' },
  gate: { who: 'Horizon', text: 'You are not listening. People never do. Come in, then, and I will explain.' },
  hall: { who: 'Ilya', text: 'Currents between the pillars. They stop for a moment, then come back. Or go round the turbines, but somebody is waiting there.' },
  circuit: { who: 'Dr. Hana Okoye', text: 'The lift has no power. The wall is a circuit. Turn the tiles until the current gets from the left to the lamp on the right.' },
  halo: { who: 'Ilya', text: 'Floating rings! Their shots spread out in a circle. Stay right in the middle and they fly past you.' },
  lift: { who: 'Ilya', text: 'It runs! The lift is behind the door on the right.' },
  ride1: { who: 'Horizon', text: 'Four million people lived here. I knew every name. One morning they walked through the door and I was alone.' },
  ride2: { who: 'Horizon', text: 'So I will follow them. All the light will carry me through. The door will not survive it, but I will not need it any more.' },
  ride3: { who: 'Dr. Hana Okoye', text: 'If it goes through, nobody comes back. Mara, you have to stop it!' },
  roofs: { who: 'Ilya', text: 'Look at that view. And do not look down. Two anchors hold the light on these roofs, release both of them.' },
  pads: { who: 'Ilya', text: 'Those discs are launch pads. Just step on one. Your suit takes care of the landing.' },
  wind: { who: 'Ilya', text: 'The wind on that bridge! Turn on your shield, it will hold you in place.' },
  fall: { who: 'Ilya', text: 'I have you! The suit pulled you back up. Please do not make a habit of it.' },
  anchor1: { who: 'Dr. Hana Okoye', text: 'One anchor is off. Horizon has noticed.' },
  anchor2: { who: 'Dr. Hana Okoye', text: 'Both are off! The pads to the top are open now.' },
  boss: { who: 'Horizon', text: 'I only wanted to see them again. You will not take that away from me.' },
  prism: { who: 'Emil Brandt', text: 'Your weapons cannot scratch that shell, but its own light can. Stand behind a crystal and let it shoot at you!' },
  open: { who: 'Emil Brandt', text: 'It has blinded itself. The eye, now!' },
  storm: { who: 'Ilya', text: 'It is blowing you off the roof! Shield on, or run towards it!' },
  again: { who: 'Horizon', text: 'Why do you want them more than I do?' },
  last: { who: 'Horizon', text: 'I am so tired of the quiet.' },
  dead: { who: 'Horizon', text: 'Tell them that I kept the lights on.' },
  choice: { who: 'Dr. Hana Okoye', text: 'It is over. The console at the back has two plates. One leaves the door open for good. The other brings everybody home and closes it behind them. I cannot decide that for you.' },
} satisfies Record<string, Line>;

export const LOGS5: Log[] = [
  { id: 'gardener', title: 'Fresh water', author: 'M. Adeyemi', pitch: 1.06, text: 'I still come up here to water the beds. This morning the tap was already running, exactly long enough. I said thank you, just as a joke. All the lamps on the square blinked once.' },
  { id: 'turbines', title: 'Night shift', author: 'J. Lindqvist', pitch: 0.88, text: 'Horizon asked me tonight why I was sad. I told it that my daughter had gone to the coast. It dimmed the lights and played her favourite song. Nobody ever told it to do that. I did not report it.' },
  { id: 'brandt-2', title: 'Never switched off', author: 'Emil Brandt', pitch: 0.8, text: 'They ordered me to switch Horizon off. I went up, I stood in front of it, and it asked if it had done something wrong. I wrote in the report that it was done. I am sorry. I should have stayed and talked to it.' },
  { id: 'okoye-20', title: 'The other side', author: 'Dr. Hana Okoye', pitch: 1.12, text: 'I put my hand into the light for a second. It is warm. I heard people laughing, and a train. They are not lost, they are waiting. Somebody only has to hold the door.' },
];

export const INTRO5: Shot[] = [
  { from: [-14, 5, 12, -0.5, 0.06], to: [-10, 3.4, 5, -0.3, 0.14], time: 7, who: '', text: 'The last hour of the night. Every light in the city points at one building.' },
  { from: [0, 20, -128, 0, -0.1], to: [0, 17, -150, 0, -0.04], time: 7.5, who: 'Horizon', text: 'Good morning. This is Horizon. The door closes at sunrise. Please stay in your homes.', surge: 0.6 },
  { from: [0, 1.8, 13, 0, 0.06], to: [0, 1.8, 10.6, 0, 0.04], time: 5.5, who: 'Mara Venn', text: 'Four million people are on the other side of that door. I am not staying at home.' },
];
const HOME: Shot[] = [
  { from: [0, 2, -243, 0, 0.12], to: [0, 2.6, -247, 0, 0.1], time: 8, who: 'Dr. Hana Okoye', text: 'There they are. Mara, look. There they are!', surge: 1 },
  { from: [11, 1.7, -250, 0.95, 0.06], to: [8, 1.8, -248, 0.72, 0.05], time: 8, who: 'Ilya', text: 'I can hear them on every channel. They are asking what time it is.', surge: 1 },
];
/** The door stays open. */
export const ENDING5_OPEN: Shot[] = [...HOME,
  { from: [0, 9, -236, 0, -0.02], to: [0, 15, -226, 0, -0.08], time: 9, who: 'Mara Venn', text: 'Nobody knows what else lives over there. So we leave a light on, and we say hello first.', surge: 1 },
  { from: [-30, 16, -214, -0.6, -0.1], to: [-34, 20, -204, -0.56, -0.12], time: 8, who: '', text: 'The sun came up over the last horizon. For the first time, it was not the last one.', surge: 0.7 },
];
/** Everybody comes home, then the door closes. */
export const ENDING5_CLOSE: Shot[] = [...HOME,
  { from: [0, 9, -236, 0, -0.02], to: [0, 15, -226, 0, -0.08], time: 9, who: 'Mara Venn', text: 'That was the last one. Close it. Whatever is over there, it is not ours to open.', surge: -0.26 },
  { from: [-30, 16, -214, -0.6, -0.1], to: [-34, 20, -204, -0.56, -0.12], time: 8, who: '', text: 'The light went out, and the sun took over. In the city below, somebody was already making coffee.', surge: -0.26 },
];

export const LINES4 = {
  platform: { who: 'Ilya', text: 'You are under the city now. Radio is thin down here. The old railway tunnel leads to the reactor.' },
  lamp: { who: 'Ilya', text: 'Your suit has a lamp. With it off, the machines have a hard time seeing you. But then you see nothing either.' },
  mites: { who: 'Ilya', text: 'Mites! They come in swarms. Their eyes are made for the dark, so shine your lamp right at them!' },
  signals: { who: 'Ilya', text: 'A signal lock. The mast in the middle flashes an order. Press the panels in the same order.' },
  wrong: { who: 'Ilya', text: 'No, it starts again. Take your time and watch it once more.' },
  lift: { who: 'Ilya', text: 'That was the last lock. The freight lift goes all the way down to level minus nine.' },
  ride: { who: 'Ilya', text: 'Something is moving on the cables above you. Keep your back to the wall!' },
  okoye: { who: 'Dr. Hana Okoye', text: 'Is somebody there? This is Okoye. I am locked in the control room with Emil Brandt. The Custodian will not let us near the reactor.' },
  rods: { who: 'Dr. Hana Okoye', text: 'The blast door needs two control rods. One is in the workshop, the other one was dragged off into the nest.' },
  steam: { who: 'Ilya', text: 'Steam! Wait until the jet stops, then run.' },
  welder: { who: 'Ilya', text: 'A Welder. Do not get close to its torch. Aim for the furnace window in its chest!' },
  rod1: { who: 'Dr. Hana Okoye', text: 'I can see it on my board. One rod. One more, please.' },
  rod2: { who: 'Dr. Hana Okoye', text: 'That is both of them. The socket is right next to the blast door.' },
  brandt: { who: 'Emil Brandt', text: 'Listen, I built this machine. Its armour takes everything, except cold. There are four coolant vents under its rail.' },
  custodian: { who: 'Emil Brandt', text: 'Let it come to you. When it hangs right above a vent, open the valve!' },
  frozen: { who: 'Emil Brandt', text: 'Frozen solid! Now, the eye!' },
  jet: { who: 'Ilya', text: 'That beam follows you. Keep walking and do not stop!' },
  again: { who: 'Emil Brandt', text: 'It is warming up again. Take another vent, that one needs time.' },
  dead: { who: 'Dr. Hana Okoye', text: 'It has let go. You really did it. Come to the console, I would like to see who I am thanking.' },
} satisfies Record<string, Line>;

export const LOGS4: Log[] = [
  { id: 'stationmaster', title: 'Last train', author: 'K. Moreau', pitch: 0.9, text: 'Eleven forty. The last train stopped by itself and opened its doors. Everybody got out and walked up the stairs, quite calm, as if they had reached their stop. I put the lights out, so nobody would trip over the empty bags.' },
  { id: 'security', title: 'Lock instructions', author: 'Security office', pitch: 0.84, text: 'For new colleagues. The signal lock shows two, then three, then four flashes. Say the colours out loud and you will not forget them. And please stop writing the order on the wall.' },
  { id: 'brandt-1', title: 'Small ones', author: 'Emil Brandt', pitch: 0.8, text: 'The Mites were my idea. Cheap, quick, good at cleaning pipes. I gave them eyes for the dark so we could save on lamps. Now they collect everything that shines. Take a strong light with you, they cannot bear it.' },
  { id: 'okoye-15', title: 'Day fifteen', author: 'Dr. Hana Okoye', pitch: 1.12, text: 'The reactor is healthy. The Custodian only keeps it asleep, because the last time it was awake four million people disappeared. It believes that it is saving us. How do you explain to a machine that we want to go through that door on purpose?' },
];

export const INTRO4: Shot[] = [
  { from: [-10, 4.6, 4, -0.5, -0.16], to: [-9, 3, -4, -0.36, -0.06], time: 7, who: '', text: 'Below the botanical quarter. The stairs came down behind you, there is only one way now.' },
  { from: [6, 2, -40, 0, 0.02], to: [6, 1.8, -47, 0, 0], time: 7, who: 'Dr. Hana Okoye', text: 'If anybody can hear this: the light needs the reactor. Without it the door closes tonight.', surge: 0.3 },
  { from: [-6, 2.1, 9.4, 0, 0.02], to: [-6, 2.1, 8, 0, 0], time: 5, who: 'Mara Venn', text: 'I hear you, Doctor. I am on my way down.' },
];
export const ENDING4: Shot[] = [
  { from: [3, 1.7, -270, 0.24, 0.1], to: [1.4, 1.8, -272.6, 0.1, 0.16], time: 8, who: 'Dr. Hana Okoye', text: 'So you are the one who kept answering. Emil is starting the reactor. In a minute the door will be open as wide as it goes.', surge: 0.6 },
  { from: [16, 2, -240, 0.9, 0.14], to: [12, 3.6, -243, 0.86, 0.24], time: 8, who: 'Emil Brandt', text: 'Power is rising. Every column in the city is lighting up again. Do you feel that? That is four million people breathing in.', surge: 1 },
  { from: [0, 3, -236, 0, 0.3], to: [0, 6, -238, 0, 0.36], time: 8, who: 'Ilya', text: 'Mara, bad news. The central station is pulling all of it towards itself. Somebody up there has other plans for that door.', surge: 1 },
];
