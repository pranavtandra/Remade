// Twenty fictional m/hardware posts. `days` is the post's age when the demo is seeded, `votes` its upvotes.
// Every other field is a field of the app's Item type (app/model.ts).
export const hardware = [
  {
    key: "nas", user: "tomasz_wrk", days: 61.3, votes: 342, photos: [21],
    title: "The EliteBook from my closet is now the family NAS",
    summary: `Finally found a use for the 2012 EliteBook that had been sitting in my closet for three years. The hinge is cracked and the battery holds about four minutes, but the board is fine, so it runs Debian with two USB drives in a mirror and shares them over Samba.

Total spend was 11 euros for a gigabit USB adapter, because the built-in port negotiates at 100 Mbit when it feels like it. The four-minute battery is actually a feature: it's just long enough to shut down cleanly when the power drops.

Six weeks in: 41 days uptime, 1.3 TB stored, one scare when a cat unplugged a drive. The mirror rebuilt overnight and nobody noticed.`,
    materials: "Old laptop, USB hard drives, Ethernet adapter", source: "My own closet. Retired in 2023 when the left hinge let go.",
    original: "Work laptop", use: "File server for a family of four", disposal: "Cracked hinge, dead battery, too slow for current video calls",
    specs: "Linux, 8 GB RAM, Ethernet, USB", hardware: "HP EliteBook, dual-core i5, 128 GB SSD for the system",
    kg: "2.3", basis: "Measured", hours: "7", cost: "12", level: "Beginner", category: "Home Lab", tools: "Screwdriver, label maker", devices: "1", purchased: "USB gigabit Ethernet adapter",
    steps: `Remove the swollen or dead battery if it shows any bulging. Mine was only tired, so it stayed.
Install Debian without a desktop environment
Set HandleLidSwitch=ignore so closing the lid doesn't suspend it
Create the mirror by drive ID, never by /dev/sdX
Share one folder per person over Samba and one common folder
Pull a drive on purpose and practise the rebuild before you trust it with photos`,
    notes: "Drives go through USB, so I would not run anything fancier than a simple mirror on it. Idle draw is higher than I'd like.", license: "Attribution", status: "Completed",
  },
  {
    key: "nas-photos", user: "oldthinkpads", days: 44.2, votes: 96, photos: [101], parents: ["nas"],
    title: "Laptop NAS, now with photo backups my parents don't have to think about",
    change: "Added scheduled phone photo backups, duplicate detection and a weekly email-free status page. Same base build, different laptop.",
    summary: `Built Tomasz's laptop NAS from a donated machine that was too beat up to give to a student, then added the part my parents actually needed: their phones back up on their own.

Phones sync over Wi-Fi between 02:00 and 04:00. A script hashes new files, drops duplicates (WhatsApp makes so many) and sorts by year and month. There's a status page that is one big green or red square, because that's the only thing my dad will look at.

First run found 9,400 duplicates out of 31,000 photos. We cancelled a cloud plan that cost 100 a year.`,
    materials: "Old laptop, USB hard drives, Android phone", source: "School refurbishing pile. Lid cracked in two places, so not suitable for a student.",
    original: "Donated laptop", use: "Automatic family photo backup", disposal: "Cracked lid, missing keys",
    specs: "Linux, 4 GB RAM, Ethernet, USB", hardware: "ThinkPad L-series, i3", requirements: "Syncthing, Python 3",
    kg: "2.1", basis: "Measured", hours: "10", cost: "0", level: "Intermediate", category: "Home Lab", tools: "Screwdriver", devices: "1",
    steps: `Follow the original build through the Samba step
Install Syncthing on the server and each phone, send-only from the phone side
Run the dedupe script in dry-run mode for a week and read the log
Turn on deletion only for exact hash matches`,
    notes: "iOS background sync is unreliable. My sister has to open the app once a week.", license: "Attribution", status: "Completed",
  },
  {
    key: "nas-ai", user: "lowrezlou", days: 24.4, votes: 187, photos: [102], parents: ["nas", "localai"], cross: "Yes",
    title: "Put a local AI model on the closet laptop server. It's slow and I love it.",
    change: "Combined the laptop server with Jide's low-memory assistant so the whole house can query it over the LAN.",
    summary: `Tomasz's server idles 95% of the day, and Jide's assistant was written for exactly this kind of CPU. So I put one on the other.

It answers questions about our own files: appliance manuals, the lease, ten years of recipes my aunt typed in Comic Sans. About 7 tokens a second with a 1.5B model at 4-bit. You ask, you go fill the kettle, there's an answer. Nothing leaves the house.

What didn't work: anything above 3B. It loads, then starts swapping and takes Samba down with it. I ended up capping the process at 3 GB with a systemd slice, and file sharing hasn't hiccuped since.`,
    materials: "Old laptop, USB hard drives, DDR3 RAM", source: "Laptop from a neighbour's garage, RAM from two dead machines",
    original: "Office laptop", use: "Offline question answering over household documents", disposal: "Replaced by employer",
    specs: "Linux, 8 GB RAM, Ethernet", hardware: "Latitude E6430, i5-3320M", requirements: "llama.cpp, Python 3, systemd",
    kg: "2.6", basis: "Estimated", hours: "14", cost: "0", level: "Intermediate", category: "Home Lab", tools: "Screwdriver", devices: "1",
    steps: `Build the file server first and make sure it's boring
Swap in matched RAM. 8 GB is the practical minimum here.
Create a systemd slice with MemoryMax=3G for the assistant
Index documents overnight, it takes hours on this CPU
Put the web page behind the LAN only`,
    notes: "Scanned PDFs without a text layer are invisible to it. OCR on this machine takes about 40 seconds a page.", license: "Open to collaboration", status: "Completed",
  },
  {
    key: "nas-power", user: "quietfan", days: 9.1, votes: 142, photos: [103], parents: ["nas-photos"],
    title: "Same laptop NAS, 40% less idle power: 17.8 W down to 10.6 W",
    change: "Took Pete's photo-backup version and measured every change at the wall until idle dropped from 17.8 W to 10.6 W.",
    summary: `I built Pete's version, put a meter on it and got annoyed. 17.8 W at idle for something that works two hours a night.

Measured at the wall, 24 h average each, one change at a time:

• Panel actually off, not just blanked: −2.1 W
• Removed the optical drive and Wi-Fi card: −0.9 W
• powertop tunables applied at boot: −1.6 W
• Spinning drives down after 20 min and moving logs to the SSD so they stay down: −2.6 W

Final: 10.6 W. That's about 63 kWh a year I'm not using. The drives were the big one, and they only stay asleep because of the log change. Before that something woke them every 11 minutes.

Next problem: the CPU never goes deeper than C3 and I suspect the USB-SATA bridge. If you know which bridge chips allow deeper sleep, please tell me.`,
    materials: "Old laptop, USB hard drives, Power meter", source: "Second-hand shop, sold as faulty for 15 euros (it was a loose RAM stick)",
    original: "Consumer laptop", use: "Low-power backup server", disposal: "Sold as not booting",
    specs: "Linux, 4 GB RAM, Ethernet, USB", hardware: "i3-4030U laptop with two 2.5 inch drives", requirements: "powertop, hdparm, systemd",
    kg: "2.0", basis: "Measured", hours: "22", cost: "16", level: "Advanced", category: "Home Lab", tools: "Wall power meter, screwdriver", devices: "1",
    steps: `Log 24 hours of baseline before touching anything
Change one thing, log another 24 hours, write it down
Use hdparm -S for spin-down and check with hdparm -C, which does not wake the drive
Move /var/log and the sync database to the SSD
Re-measure after every kernel update`,
    notes: "Stuck at package C3. Need help identifying a USB-SATA bridge that supports link power management.", license: "Feedback wanted", status: "Completed",
  },
  {
    key: "water", user: "greenhouse_gil", days: 83.4, votes: 118, photos: [104],
    title: "Arduino watering for the seedling bench, built from a dead coffee machine",
    summary: `We lose a tray of seedlings every summer because somebody assumes somebody else watered them. This is my fix.

The pump and silicone tubing came out of a coffee machine that was headed for the skip. An old Uno reads two moisture probes and runs the pump for four seconds when both say dry. That's the whole program. There is no app and that is on purpose.

It has kept 60 plugs of lettuce alive through two hot weekends. The cheap two-prong probes corrode in about three weeks though, so I've gone through four of them. If you copy this, spend the extra pound on capacitive ones.`,
    materials: "Arduino Uno, Water pump, Moisture sensor, Silicone tubing", source: "Coffee machine from the office kitchen, Arduino from a school workshop box",
    original: "Espresso machine pump", use: "Automatic seedling watering", disposal: "Heating element failed",
    specs: "Moisture sensor, 5 V, Arduino", hardware: "Arduino Uno R3, vibration pump through a relay module",
    kg: "1.4", basis: "Estimated", hours: "9", cost: "8", level: "Beginner", category: "Garden", tools: "Soldering iron, side cutters", devices: "1", purchased: "Relay module, four moisture probes",
    steps: `Unplug the machine and leave it a day before opening it
Remove the pump and flush it with vinegar, then water
Mains pumps need an enclosed relay and an RCD outlet. If that sentence is new to you, use a 5 V aquarium pump instead.
Put probes at opposite ends of the tray
Require both probes to read dry before pumping`,
    notes: "No way to know it ran while I'm away. Resistive probes corrode quickly.", license: "Attribution", status: "Completed",
  },
  {
    key: "water-esp", user: "priya.builds", days: 57.2, votes: 164, photos: [22], parents: ["water"],
    title: "Gil's seedling waterer, but on an ESP32 so I can see it from work",
    change: "Replaced the Arduino Uno with an ESP32 for Wi-Fi reporting, swapped to capacitive probes and a 5 V pump.",
    summary: `Remake of Gil's coffee-machine waterer. His logic is good so I kept it: two probes, both must agree, short pump burst. What I wanted was to know it had run.

Changes:
• ESP32 instead of the Uno, publishing moisture and pump events over MQTT
• Capacitive probes, no corrosion after eight weeks
• 5 V pump from a dead cat fountain, so no mains near water
• If Wi-Fi is down it keeps watering and queues up to 200 readings

One trap: capacitive probes on ADC2 pins read garbage as soon as Wi-Fi starts. Use GPIO 32 to 39. I lost an evening to that.

Runs four chilli pots on my balcony. It also told me I had been overwatering for about two years.`,
    materials: "ESP32, Water pump, Capacitive moisture sensor, Breadboard", source: "Pump from a broken pet fountain, enclosure is a takeaway box",
    original: "Pet water fountain", use: "Balcony watering with remote status", disposal: "Cracked fountain bowl",
    specs: "WiFi, Moisture sensor, ESP32", hardware: "ESP32 DevKit, MOSFET pump driver", requirements: "Arduino core for ESP32, MQTT broker",
    kg: "0.6", basis: "Estimated", hours: "12", cost: "14", level: "Intermediate", category: "Garden", tools: "Soldering iron, multimeter", devices: "1", purchased: "ESP32 board, two capacitive probes",
    steps: `Calibrate each probe in dry soil and in a glass of water, they differ by up to 15%
Wire probes to ADC1 pins only
Drive the pump through a logic-level MOSFET with a flyback diode
Set a hard limit of 10 pump seconds per hour in firmware
Test with the router unplugged`,
    notes: "Draws 80 mA all day because it never sleeps. Fine on USB, hopeless on battery.", license: "Open to collaboration", status: "Completed",
  },
  {
    key: "water-solar", user: "dee_solders", days: 5.3, votes: 28, photos: [105], parents: ["water-esp"],
    title: "Solar version of the ESP32 waterer (dies on day three of cloud, help)",
    change: "Made it run off-grid from a salvaged garden-light panel and 18650 cells pulled out of a laptop battery.",
    summary: `Priya's build, but for the community plot where there's no outlet. Panel is from a dead garden light, the two 18650s are survivors from a laptop pack we got at the repair café. They tested at 1,900 and 1,850 mAh, so perfectly usable.

I added deep sleep, waking every 15 minutes. By my maths it should average under 2 mA. My meter says 11. On sunny days that doesn't matter. After about three grey days it browns out.

I think it's the dev board itself (regulator plus the USB chip plus that red LED), but I'd like a second opinion before I start scraping parts off a working board.`,
    materials: "ESP32, Solar panel, 18650 cells, Capacitive moisture sensor", source: "Garden light from the kerb, cells from a repair café laptop battery",
    original: "Garden light and laptop battery", use: "Off-grid watering for a community plot", disposal: "Light's own battery had leaked, laptop pack had one dead cell group",
    specs: "WiFi, Moisture sensor, ESP32, Solar", hardware: "ESP32 DevKit, TP4056 charger with protection, 6 V 1 W panel", requirements: "Arduino core for ESP32",
    kg: "0.5", basis: "Measured", hours: "11", cost: "6", level: "Intermediate", category: "Garden", tools: "Soldering iron, cell tester, multimeter", devices: "2", purchased: "TP4056 board",
    steps: `Never open a swollen pack. Discard any cell below 2.5 V or that gets warm on charge.
Capacity-test every cell and pair similar ones
Use a charger board that includes over-discharge protection
Add deep sleep and power the probes from a GPIO so they're off between readings`,
    notes: "Sleep current is 11 mA instead of under 2 mA. Need help with power optimization: regulator choice and whether to drop the dev board.", license: "Feedback wanted", status: "Need help",
  },
  {
    key: "monitor", user: "dee_solders", days: 72.1, votes: 487, photos: [106],
    title: "Turned a broken laptop's screen into a portable second monitor for $31",
    summary: `Someone brought a laptop to the repair café with a drowned motherboard and a perfect 1080p IPS panel. The panel would have gone in the bin with everything else.

If you haven't done this: look up the exact model number on the sticker on the BACK of the panel, then buy a driver board listed for that model. Mine was $23. The frame is two sheets of 3 mm plywood from an old drawer bottom and the stand is a cookbook easel. It runs off a USB-C battery at about 6 W.

I've used it at every repair café since. People keep asking to buy it, and I keep telling them they probably already have one in a cupboard.

Mistakes so you can skip them:
1. I ordered a board for the laptop model, not the panel model. Wrong connector.
2. I folded the ribbon cable too sharply on the first try and got a green line. Gentle curve, tape it down.
3. Don't screw into the panel edges. Ever.`,
    materials: "Laptop display, Driver board, Plywood", source: "Repair café drop-off with liquid damage",
    original: "Laptop screen", use: "Portable second monitor", disposal: "Motherboard failed after a coffee spill",
    specs: "HDMI, USB-C power, 1920x1080", hardware: "15.6 inch IPS eDP panel, 30-pin",
    kg: "1.1", basis: "Measured", hours: "5", cost: "31", level: "Beginner", category: "Displays", tools: "Plastic pry tool, screwdriver, saw", devices: "1", purchased: "Driver board, M2 standoffs",
    steps: `Disconnect the battery before anything else
Read the model number off the back of the panel
Order a driver board for that exact panel, check 30-pin or 40-pin
Test it flat on a table before building any frame
Cut a frame with 2 mm clearance all round and hold the panel with foam strips
Route the ribbon cable in a loose curve and tape it`,
    notes: "Brightness control needs a button board on a short cable. Still looking for a neat place to mount it.", license: "Attribution", status: "Completed",
  },
  {
    key: "phonecam", user: "lowrezlou", days: 33.2, votes: 52, photos: [],
    title: "Cracked Android phone as a porch camera, no cloud account",
    summary: `Galaxy S7, screen smashed, camera perfect. It sits in the window over the porch and streams to the old laptop in my closet, which records only when something moves. No subscription, no doorbell company.

Took the battery out and run it from a small buck converter at 4.0 V, because a phone that lives on a charger behind sunny glass will eventually puff up. That was the fiddliest part. The phone refuses to boot unless the converter can supply about 2 A for a moment.

False alarms went from 60 a day to 5 once I masked off the tree.`,
    materials: "Android phone, Buck converter, Old laptop", source: "Kitchen drawer", original: "Smartphone", use: "Motion-triggered porch camera", disposal: "Smashed screen, repair cost more than the phone",
    specs: "Android, Camera, WiFi, 4 GB RAM", hardware: "Galaxy S7", requirements: "RTSP camera app, motion detection on the server",
    kg: "0.15", basis: "Estimated", hours: "6", cost: "4", level: "Intermediate", category: "Electronics", tools: "Heat gun, soldering iron", devices: "1", purchased: "Buck converter",
    steps: `Factory reset and block the phone's internet access at the router
Remove the battery and feed the terminals from a regulated supply that can handle 2 A peaks
Point it only at your own property
Mask trees and the street out of the motion area`,
    notes: "Night image is poor through glass because of reflections.", license: "Attribution", status: "Completed",
  },
  {
    key: "cnc", user: "kaiwen_l", days: 2.2, votes: 39, photos: [107],
    title: "Mini CNC from DVD drives: both axes move, repeatability is terrible",
    summary: `Has anyone got decent repeatability out of old DVD drive steppers? My club has X and Y working on GRBL with a pen in place of a spindle, but we can't get it to come back to the same point.

Setup: two sleds from dead DVD writers, A4988 drivers, Uno with a CNC shield. 20 steps per rev, 3 mm lead screw, so 0.15 mm per full step. We draw a 20 mm square ten times and the corners wander by up to 0.6 mm. It's worse in Y, which carries the bed.

Tried so far: lower acceleration (helped a bit), more current (motors got hot, no better), 1/16 vs 1/8 microstepping (no difference).

The students want to engrave name tags for the open day, so 0.2 mm would be plenty. Six dead drives gave us everything except the shield, so we can afford to experiment.`,
    materials: "DVD drives, Stepper motors, Arduino Uno, CNC shield", source: "Six dead drives from the school's old computer lab",
    original: "Optical drives", use: "Pen plotter and light engraving for students", disposal: "Lab moved to machines without optical drives",
    specs: "Arduino, Stepper, 12 V", hardware: "Uno, CNC shield, two A4988 drivers", requirements: "GRBL 1.1",
    kg: "1.9", basis: "Estimated", hours: "16", cost: "13", level: "Intermediate", category: "Robotics", tools: "Screwdriver, calipers, hacksaw", devices: "6", purchased: "CNC shield with drivers",
    steps: `Open the drives and keep the sled, both rails and the stepper together as one unit
Find the coil pairs with a multimeter
Mount X above Y at a true right angle, use a square
Set steps per mm to 106.67 at 1/16 microstepping, then measure and correct`,
    notes: "Corners drift up to 0.6 mm over ten passes. Need help with mechanical design: anti-backlash on a 3 mm lead screw and stiffening the Y sled.", license: "Open to collaboration", status: "Need help",
  },
  {
    key: "rover", user: "rafa.mp4", days: 12.4, votes: 62, photos: [108],
    title: "dead RC truck → rover that drives itself (into my fence, mostly)",
    summary: `truck was my cousin's, receiver fried, everything mechanical still good. ripped out the radio, put in a raspberry pi 3 i already had + a gps from a broken drone.

it follows waypoints around the park!! within like 2-3 m. then the motor pulls hard, the compass goes insane and it turns left into whatever is there

pretty sure it's noise. right now it's jumper wires and hot glue, the motor current runs right next to the compass. i want to do a real pcb: 3S battery in, 5V 3A for the pi, motor driver, and the compass on a cable far away. i have drawn it in kicad but i have never done a board with motors on it and i don't want to pay to find out it's wrong.

can someone who does this for real look at my layout before i order?`,
    materials: "RC car, Raspberry Pi, GPS module, Motor driver", source: "Cousin's garage and a crashed drone", original: "Toy RC truck", use: "Waypoint-following rover", disposal: "Receiver burned out",
    specs: "Linux, 1 GB RAM, GPS, Camera", hardware: "Raspberry Pi 3, NEO-6M GPS, brushed motor", requirements: "Python 3, gpsd",
    kg: "1.7", basis: "Estimated", hours: "35", cost: "19", level: "Intermediate", category: "Robotics", tools: "Soldering iron, hot glue, optimism", devices: "2", purchased: "Motor driver board",
    steps: `strip the old receiver, keep the steering servo and the motor
wire the servo to its own 5V, not the pi's
add a physical kill switch BEFORE the first autonomous drive
walk next to it. seriously`,
    notes: "Compass swings up to 70 degrees when the motor draws current. Need a PCB design review: ground layout, 5 V regulator, and where to put the magnetometer.", license: "Open to collaboration", status: "Need help",
  },
  {
    key: "keyboard", user: "bennyhex", days: 15.2, votes: 23, photos: [109], topic: true, status: "Question", category: "Component Sourcing",
    title: "Desoldered 87 switches from a dead office keyboard. Worth building a new one around them?",
    summary: `The board is a late-90s thing with proper clicky switches. PCB is cracked straight through but the switches feel great, maybe three are scratchy.

I've got them all out with a pump and wick. Plan is a hand-wired 65% on a plate cut from an old aluminium sign, with a Pro Micro running QMK. Caps from the same board mostly fit except the bottom row.

Two questions for anyone who's gone down this road. Do you open and clean every switch, or only the bad ones? And has anybody found a source for used 6.25u stabilisers, or do I give in and buy new?`,
    materials: "Mechanical switches, Aluminium sheet, Pro Micro",
  },
  {
    key: "air", user: "marisol.q", days: 38.3, votes: 131, photos: [110],
    title: "ESP32 air quality monitor, and six weeks of finding out how wrong it was",
    summary: `Built from an ESP32 and a particulate sensor pulled from a discarded air purifier (the fan had failed, the sensor was fine). The electronics took a weekend. Making the numbers mean something took six weeks.

I placed it beside our department's reference monitor for 41 days. Raw PM2.5 read 38% high on average and nearly double on foggy mornings, because these optical sensors count water droplets as dust. With a humidity correction fitted on the first 20 days, the error on the remaining 21 days fell to about 9%.

Three points for anyone building one:

1. Report the humidity next to the PM value. Without it nobody can judge the reading.
2. Fit the correction on one period and test it on another. Mine looked perfect until I did this.
3. Do not enclose the sensor with the ESP32. The board's heat lowers the local humidity and hides the problem.

There are now four of these at primary schools near a busy road. The enclosures are drainpipe offcuts.`,
    materials: "ESP32, Particulate sensor, Humidity sensor, Drainpipe", source: "Air purifier left for bulk collection",
    original: "Air purifier sensor", use: "Neighbourhood PM2.5 monitoring", disposal: "Purifier fan failure",
    specs: "WiFi, ESP32, PM2.5 sensor", hardware: "ESP32 DevKit, laser particulate sensor, SHT31", requirements: "ESPHome or Arduino core, MQTT broker",
    kg: "0.9", basis: "Measured", hours: "26", cost: "17", level: "Intermediate", category: "Environment", tools: "Soldering iron, hole saw", devices: "4", purchased: "Humidity sensors, ESP32 boards",
    steps: `Check the donor sensor's fan spins freely and clean the inlet with dry air
Mount the sensor low and the ESP32 high in separate chambers
Log raw values. Apply corrections later, never on the device.
Co-locate with a reference instrument for at least three weeks
Publish the correction and its error together`,
    notes: "The correction was fitted at 2,300 m altitude in a dry climate. It will not transfer to a coastal city without refitting.", license: "Attribution", status: "Completed",
  },
  {
    key: "scope", user: "nettle", days: 27.1, votes: 212, photos: [111],
    title: "$0 microscope: flipped the lens in a webcam from the e-waste bin",
    summary: `You unscrew the lens, turn it around, and hold it in place with a bit of heat-shrink. That's it. That's the project.

Okay, slightly more: focus works by moving the sample, so I made a stage out of three bolts and a scrap of acrylic. Quarter turn = about 0.2 mm. Light is a phone torch bounced off paper.

I can see individual pixels on my phone screen, onion cells, and exactly how bad my soldering is. 640x480 is enough. It's now the lab's official "is that a cold joint" machine because the real one is booked until March.`,
    materials: "Webcam, Acrylic scrap, Bolts", source: "University e-waste bin", original: "Video call webcam", use: "Inspection microscope for solder joints", disposal: "Replaced with a 1080p model",
    specs: "USB, Camera, Linux", hardware: "Generic VGA webcam",
    kg: "0.2", basis: "Estimated", hours: "2", cost: "0", level: "Beginner", category: "Electronics", tools: "Small screwdriver, drill", devices: "1",
    steps: `Unscrew the lens barrel. If it's glued, warm it gently.
Flip it and secure it with heat-shrink or tape, keep fingers off the sensor
Drill three holes in the acrylic and make a stage with bolts and wing nuts
Light from the side, not from above
Photograph a ruler first so you can work out the scale`,
    notes: "Edges are blurry because the flipped lens isn't perfectly centred. Good enough for solder joints, not for measuring.", license: "Attribution", status: "Completed",
  },
  {
    key: "arm", user: "mkovacs", days: 19.3, votes: 37, photos: [112, 19],
    title: "4-axis arm from two scrapped 3D printers. The elbow joint is my problem.",
    summary: `Two printers were being thrown out at work: one with a dead mainboard, one with a warped bed. Between them I had nine NEMA 17 motors, four belts, a good power supply, linear rods and more M3 screws than I'll use in this life.

The arm lifts 350 g at 300 mm reach. Base and shoulder are solid. The elbow is a printed 5:1 belt reduction and it flexes: about 2.5 mm of sag at full reach with the gripper empty, and it rings for a second after each stop.

I can calculate a stiffer joint. I cannot find the time to draw one that still prints without supports on a 220 mm bed. If somebody enjoys CAD, the constraints are: 5 mm shaft, GT2 belt, 608 bearings (I have dozens) and max 180 g for the whole joint.

STEP files available to whoever wants to try. Remaking the arm with a different elbow is also very welcome.`,
    materials: "3D printer parts, Stepper motors, 608 bearings, GT2 belts", source: "Two printers scrapped by my employer", original: "FDM 3D printers", use: "Desktop pick-and-place arm", disposal: "Dead mainboard and warped bed, not economic to repair",
    specs: "Stepper, 24 V, USB, Linux", hardware: "Nine NEMA 17 motors, salvaged 24 V supply", requirements: "Klipper, Python 3",
    kg: "6.4", basis: "Measured", hours: "60", cost: "22", level: "Advanced", category: "Robotics", tools: "3D printer, hex keys, calipers", devices: "2", purchased: "Bearings, belt tensioners",
    steps: `Sort the salvaged motors by shaft length and test each one for smooth rotation
Print the base and shoulder in PETG, 5 perimeters
Fit the 5:1 reduction and tension the belts by pitch, about 110 Hz
Home against hard stops at low current`,
    notes: "Elbow flex of 2.5 mm at 300 mm reach. Need help with CAD modeling of a stiffer joint that prints without supports.", license: "Open to collaboration", status: "Need help",
  },
  {
    key: "router", user: "nettle", days: 50.3, votes: 16, photos: [], topic: true, status: "Question", category: "Software Integration",
    title: "Can a 2013 router with 8 MB flash do network monitoring, or am I dreaming?",
    summary: `Our flat's internet drops every evening and the provider says it's fine. I have a retired router (8 MB flash, 64 MB RAM) and I'd like it to sit there and prove otherwise: ping a few hosts, log latency, show a graph.

OpenWrt installs, but after LuCI I have about 300 KB free. Every monitoring package I've looked at is bigger than that. Am I missing something obvious or should this go in the recycling after all?`,
    materials: "WiFi router, USB flash drive",
  },
  {
    key: "compost", user: "greenhouse_gil", days: 0.31, votes: 3, photos: [113], topic: true, status: "Help request", category: "Electronics",
    title: "What temperature probe survives inside a compost heap?",
    summary: `Third probe has died. I'm logging three depths in the garden's compost bays so volunteers know when to turn them (we aim for 55 to 65 °C). The steel-tipped DS18B20s work beautifully for about five weeks, then the readings go to −127 and that's that. When I cut one open there was brown water behind the epoxy.

Heat-shrink with glue bought me one extra week. I've got a scrapped dishwasher here with what looks like a thermistor in a proper sealed stainless tube. Has anyone reused one of those? I can solder but I don't know how to work out which thermistor it is.`,
    materials: "Temperature probe, ESP32, Dishwasher parts",
  },
  {
    key: "tablet", user: "yuki_t", days: 66.4, votes: 38, photos: [114],
    title: "2014 tablet as a kitchen dashboard: buses, bins, weather",
    summary: `The tablet stopped getting updates in 2017 and most apps won't install any more. The browser still works, so everything is one web page.

It shows the next three buses, which bin goes out tonight, and the weather. Text is 48 px or larger so you can read it from the stove. Old browser, so no grid and no modern JavaScript: plain ES5, table layout, one request a minute. It felt like 2011 and I had a good time.

The frame is a cutlery tray. Screen dims at 22:00 using a small kiosk app.`,
    materials: "Old tablet, Wood tray, USB charger", source: "Family drawer", original: "Media tablet", use: "Always-on kitchen information display", disposal: "No security updates since 2017",
    specs: "Android, Touchscreen, Speaker, WiFi, 2 GB RAM", hardware: "10 inch Android 5 tablet", requirements: "Kiosk browser app",
    kg: "0.7", basis: "Measured", hours: "8", cost: "3", level: "Beginner", category: "Displays", tools: "Saw, sandpaper", devices: "1", purchased: "Right-angle USB cable",
    steps: `Remove accounts and personal data, then isolate the tablet on a guest network
Limit charging to around 60% if the ROM allows it, a tablet at 100% forever will swell
Write for the oldest browser you must support
Set the page to reload itself at 04:00, it leaks memory`,
    notes: "Burn-in is starting on the bus icon. I now shift the layout by a few pixels every hour.", license: "Attribution", status: "Completed",
  },
  {
    key: "aac", user: "clara_slp", days: 17.3, votes: 268, photos: [20], parents: ["tablet"],
    title: "A donated tablet that speaks for a six-year-old. Looking for accessibility testers.",
    change: "Took Yuki's locked-down kiosk setup and large-target layout and rebuilt the page as a picture communication board with offline speech.",
    summary: `I'm a speech-language pathologist. A dedicated communication device costs several thousand and the wait here is about seven months. Yuki's kitchen dashboard showed me that a ten-year-old tablet can be locked to a single page with huge buttons, and that is most of what I needed.

This one has nine picture buttons per page, recorded phrases in a familiar voice and no network connection at all. The stand is angled at 35° so it can be reached from a wheelchair tray. One child has used it for five weeks with their family and me. They now ask for things that aren't on the board, which is the best bug report I've had.

To be clear about what it is: a stopgap while families wait, set up together with a therapist. It is not a medical device.

What I need: people who use switch access, have a tremor or low vision, or work with someone who does. Accidental double taps are the main issue and my fix (ignore a second tap for 600 ms) is a guess.`,
    materials: "Old tablet, Scrap wood, Speaker", source: "Two tablets donated by a dental practice", original: "Waiting room tablet", use: "Picture-based communication aid", disposal: "Too slow for the check-in app",
    specs: "Android, Speaker, Touchscreen, 2 GB RAM", hardware: "10 inch Android tablet, wooden stand", requirements: "Android 5 or later, kiosk browser app",
    kg: "1.3", basis: "Measured", hours: "30", cost: "9", level: "Intermediate", category: "Accessibility", tools: "Saw, sander", devices: "2", purchased: "Clamp-on speaker",
    steps: `Agree the vocabulary with the person, their family and their therapist first
Record phrases in a voice they choose
Lock the tablet to the one page and turn off every notification
Round over all edges of the stand
Keep a printed paper board as a backup. Batteries run out.`,
    notes: "Accidental double taps, and glare under classroom lights. Need accessibility testing with switch users and people with tremor.", license: "Open to collaboration", status: "Need help",
  },
  {
    key: "skate", user: "rafa.mp4", days: 3.9, votes: 21, photos: [115],
    title: "found an electric skateboard in a bin. it's 80% alive. need a BMS",
    summary: `no remote, no charger, one wheel melted, but the motors spin and the controller wakes up. somebody paid like 600 for this

opened the pack: 10S2P, 18 of 20 cells are fine at 3.9V, one pair is at 0.4 so those are going to the battery recycling point, not back in the board. the BMS has a burned mosfet and no markings i can read

so what i'm looking for is a 10S BMS, 30A continuous, that fits in 65 x 45 x 12 mm. everything i find online is 20 mm thick and the deck won't close. has anyone pulled one out of a scooter that would fit? or know what to search for

so far: 0 spent, new wheel from an old longboard`,
    materials: "Electric skateboard, 18650 cells, Longboard wheels", source: "Bin behind an apartment block, asked the caretaker first", original: "Electric skateboard", use: "Electric skateboard, again", disposal: "Failed battery protection board",
    specs: "Brushless motor, 36 V", hardware: "Dual hub motors, 10S2P pack",
    kg: "7.2", basis: "Estimated", hours: "9", cost: "0", level: "Advanced", category: "Repair", tools: "Multimeter, insulated tools", devices: "1",
    steps: `take off rings and watches, 36V packs can weld
measure every cell group before touching anything
cells under 2V get recycled, never recharged
no riding until the BMS is replaced and the pack has done three supervised charge cycles outside`,
    notes: "Need help finding a replacement component: 10S 30 A BMS no thicker than 12 mm.", license: "Feedback wanted", status: "Need help",
  },
];
