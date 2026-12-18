import { blank, migrate, type Data, type Item } from "./model";
export function upgrade(d: Data) {
  migrate(d);
  if ((d.version || 0) >= 2) return demoMedia(d);
  let added: Item[] = [];
  const pairs = [
    [
      "Computer Vision Recycling Classifier",
      "Discarded Android Phone Camera",
      "AI Recycling Assistant",
      "Python, TensorFlow Lite, Kotlin",
      "Android, Camera",
      "Android, Camera, 3 GB RAM",
      "Classify recyclable packaging offline from a camera image",
      "The model confuses clear PET with glass",
      "Calibrate low-confidence predictions",
      "Test inference on a low-memory phone",
      "Old smartphone",
      "The cracked display made daily use difficult",
    ],
    [
      "Gesture Recognition Library",
      "Salvaged Robotic Gripper",
      "Gesture-Controlled Robotic Gripper",
      "Python, OpenCV",
      "Linux, USB",
      "Linux, USB, Servo",
      "Control a robotic gripper with hand gestures",
      "The wrist jitters under low light",
      "Smooth landmark coordinates",
      "Map gestures to servo commands",
      "Servo, Aluminum",
      "Retired lab kit",
    ],
    [
      "Offline Speech Communication",
      "Old Tablet Dashboard",
      "Offline Communication Tablet",
      "Kotlin, SQLite",
      "Android, Speaker",
      "Android, Speaker, Touchscreen",
      "Play saved phrases through a simple accessible interface",
      "Voice packs take too much space",
      "Compress recorded phrases",
      "Test larger touch targets",
      "Tablet",
      "No longer receives browser updates",
    ],
    [
      "Local AI Assistant for Older Computers",
      "Old Laptop Home Server",
      "Repurposed Laptop AI Server",
      "Python, llama.cpp",
      "Linux, 4 GB RAM",
      "Linux, 8 GB RAM, Ethernet",
      "Answer local document queries on an offline server",
      "Long contexts exceed memory",
      "Add memory limits",
      "Benchmark smaller models",
      "Laptop",
      "Broken hinge",
    ],
    [
      "Smart Garden Monitoring Software",
      "Reused Electronics Garden Sensor",
      "Smart Garden Monitoring Station",
      "Python, MQTT",
      "WiFi, Moisture sensor",
      "WiFi, Moisture sensor, ESP32",
      "Monitor garden soil moisture and flag dry beds",
      "Readings drift after heavy rain",
      "Calibrate moisture thresholds",
      "Add an offline queue",
      "Microcontroller, Sensor",
      "Retired irrigation controller",
    ],
  ];
  pairs.forEach(
    (
      [
        title,
        device,
        result,
        stack,
        requirements,
        specs,
        goal,
        notes,
        task,
        test,
        materials,
        disposal,
      ],
      i,
    ) => {
      let date = Date.now() - (i + 1) * 4200000;
      let sw = {
        ...blank,
        community: "software",
        id: "s" + i,
        user: d.users[i + 8],
        title,
        date,
        stack,
        requirements,
        category: i < 2 ? "Computer Vision" : "Automation",
        status: i === 1 ? "Revived" : "Open for Adoption",
        license: "MIT",
        summary:
          goal +
          ". The prototype works, but I ran out of time after our hackathon.",
        history:
          "The first demo runs locally. " +
          notes +
          ". I paused after the event and need help testing on real devices.",
        notes,
        tasks: task + "\n" + test,
        skills: stack,
        steps:
          "Install the runtime for " +
          stack.split(",")[0] +
          ". Load the sample configuration and run the local tests.",
        reuse: goal + " using the existing prototype.",
        readme:
          "# " +
          title +
          "\n\n" +
          goal +
          ".\n\nInput requirements · " +
          requirements +
          "\n\nKnown issue · " +
          notes +
          "\n\nNext milestone · " +
          task,
        completion: "72",
        maintainer: i === 1 ? d.users[22] : "",
      };
      let hw = {
        ...blank,
        id: "h" + i,
        user: d.users[i + 2],
        date: date - 1000000,
        title: device,
        materials,
        source: "Local repair café",
        original: materials,
        disposal,
        specs,
        category: "Electronics",
        tools: "Screwdriver",
        license: "Open to collaboration",
        use: goal,
        summary:
          disposal +
          ". I kept the working parts to " +
          goal.toLowerCase() +
          ".",
        steps:
          "Inspect and clean the recovered parts\nTest " +
          specs +
          "\nMount in a stable housing",
        notes: "Looking for a lightweight way to " + goal.toLowerCase() + ".",
        status: "Prototype",
      };
      let combo = {
        ...hw,
        id: "c" + i,
        user: d.users[i + 15],
        date: date + 600000,
        title: result,
        summary:
          goal +
          ". I integrated the prototype and tested it on the recovered device.",
        status: "Completed",
        devices: "1",
        cross: "Yes",
        parent: sw.id,
        extra: hw.id,
        relationship: "Combined with",
        change: test,
        notes: task,
      };
      added.push(sw, hw, combo);
      if (sw.maintainer)
        d.events.push({
          kind: "history",
          id: "adopt" + i,
          target: sw.id,
          user: sw.user,
          body:
            sw.maintainer + " adopted this project and resumed development.",
          ref: "adopt",
          date,
        });
    },
  );
  [
    "How can we label ambiguous packaging without cloud inference?",
    "What would you test before adopting a robotics library?",
    "How small can an offline speech pack get?",
    "Which Linux tools run on 4 GB of RAM?",
    "Anyone testing MQTT in a greenhouse?",
  ].forEach((title, i) =>
    added.push({
      ...blank,
      id: "swpost" + i,
      topic: true,
      community: "software",
      user: d.users[i],
      title,
      category: "Technical Questions",
      summary:
        added[i * 3].notes + ". Has anyone solved this on older hardware?",
      date: Date.now() - i * 9000000,
    }),
  );
  added.forEach((x, i) => {
    for (let j = 0; j < 18 - (i % 12); j++)
      d.events.push({
        id: x.id + "-v" + j,
        kind: "vote",
        target: x.id,
        user: d.users[(j + i + 1) % 25],
        body: "",
        ref: "",
        date: x.date,
      });
    d.events.push({
      id: x.id + "-reply",
      kind: "comment",
      target: x.id,
      user: d.users[23],
      body: [
        "Could you share your PET test images?",
        "Have you tested with a fixed camera angle?",
        "Can this run with airplane mode enabled?",
        "I have a spare machine for memory tests.",
        "I can test outside with spotty WiFi.",
      ][i < 15 ? Math.floor(i / 3) : i - 15],
      ref: "",
      date: x.date,
    });
  });
  d.items = [
    added[0],
    d.items[0],
    added[1],
    added[3],
    ...d.items.slice(1),
    ...added.filter((_, i) => ![0, 1, 3].includes(i)),
  ].filter(Boolean);
  return demoMedia(d);
}
function demoMedia(d: Data) {
  for (let [i, id] of ["h0", "h1", "h2", "h3", "h4", "c0"].entries()) {
    const x = d.items.find((b) => b.id === id);
    if (x && !x.photos.length) x.photos = ["/" + (18 + i) + ".webp"];
  }
  d.version = 3;
  return d;
}
