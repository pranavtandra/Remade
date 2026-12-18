import { blank, type Data } from "./model";
export function seed(): Data {
  let users =
    "alexchen maya.k finnlee sofia julian noah rina kai liv arlo jordan mia robin elena teo ada summer ben zoe diego lucy meera jo nate emma".split(
      " ",
    );
  let d: Data = { users, me: "", items: [], events: [] };
  let rows = [
    "Laptop Fan Desk Cooler|Laptop fan, Scrap wood, USB cable|I mounted a spare cooling fan in an angled oak cradle for a quieter desk breeze.|Shape side cheeks to fit the fan;Drill pivot holes and secure the guarded USB fan",
    "Self-Watering Planter|Plastic bottle, Cotton cord|A cotton wick keeps my windowsill basil watered over the weekend.|Cut the clean bottle in half and smooth edges;Thread wick through cap and invert above reservoir",
    "Patchwork Denim Tote|Denim, Fabric scraps|Worn jeans became a sturdy market bag with the original pockets intact.|Cut equal squares and piece into panels;Join panels and reinforce strap seams",
    "Skateboard Wall Shelf|Skateboard, Metal brackets|A snapped deck now holds my favorite paperbacks.|Sand the chipped edges;Fix brackets to studs and secure deck",
    "Vintage Bluetooth Speaker|Electronics, Wood|Two salvaged drivers fit perfectly inside an old sewing box.|Trace driver openings and cut;Fit drivers and a compatible speaker module",
    "Cardboard Desk Drawers|Cardboard, Paper|Layered shipping boxes keep all my small parts sorted.|Laminate box walls;Fold drawer trays with thumb openings",
    "Wine Bottle Pendant|Glass, Cork|Green glass softens the light over my table.|Clean the empty shade;Have a professional install the fixture",
    "Rolling Pallet Table|Pallet wood, Casters|Stacked pallet boards make a low table with room for magazines.|Sand clean untreated boards;Join frames and bolt on locking casters",
    "Bicycle Wheel Clock|Metal, Bicycle wheel|The old spokes mark time in my studio.|Remove the tire;Fit a clock movement through the hub",
    ...[
      "Twin Fan Desk Cooler",
      "Temperature-Controlled Desk Fan",
      "Solar Desk Cooler",
      "Hanging Bottle Garden",
      "Hydroponic Herb Stand",
      "Cat Bottle Planter",
      "Denim Pocket Organizer",
      "Quilted Laptop Sleeve",
      "Denim Trail Backpack",
    ].map(
      (t, i) =>
        t +
        "||" +
        [
          "Added a second fan for a wider desk.",
          "A temperature sensor switches the fan on automatically.",
          "A salvaged solar panel powers the fan by the window.",
          "Suspended three bottles vertically to save space.",
          "Added a wooden rack to hold three herb cuttings.",
          "Painted ears turn the base into a playful pot.",
          "Kept six pockets for drawing tools.",
          "Added quilt batting to cushion my laptop.",
          "Added adjustable straps and a flap for cycling.",
        ][i],
    ),
  ];
  rows.forEach((r, i) => {
    let [title, materials, summary, steps] = r.split("|"),
      n = i < 9 ? i : Math.floor((i - 9) / 3),
      base = d.items[n],
      id = String(i + 1),
      date = Date.now() - (i + 1) ** 2 * 3600000;
    let original = [
      "Computer cooling",
      "Drink container",
      "Work clothes",
      "Skating",
      "Audio playback",
      "Shipping",
      "Wine storage",
      "Freight",
      "Cycling",
    ][n];
    d.items.push({
      ...blank,
      id,
      date,
      user: users[i],
      title,
      materials: materials || base.materials,
      summary,
      steps: steps?.replace(";", "\n") || base.steps + "\n" + summary,
      source: [
        "Repair shop",
        "Kitchen",
        "Closet",
        "Skate park",
        "Thrift shop",
        "Mailroom",
        "Restaurant",
        "Warehouse",
        "Bike shop",
      ][n],
      original,
      use: title,
      photos: ["/" + i + ".webp"],
      kg: String([0.8, 0.06, 0.5, 1.4, 2, 0.45, 0.35, 14, 1.1][n]),
      hours: String((n % 3) + 2),
      tools: [
        "Drill, saw",
        "Scissors",
        "Sewing machine",
        "Drill",
        "Saw",
        "Knife",
        "Glass tools",
        "Saw",
        "Wrench",
      ][n],
      category: [
        "Electronics",
        "Garden",
        "Fabric",
        "Furniture",
        "Electronics",
        "Storage",
        "Lighting",
        "Furniture",
        "Home",
      ][n],
      level: n % 2 ? "Beginner" : "Intermediate",
      parent:
        i < 9
          ? ""
          : String(
              ({ 10: 10, 13: 13, 16: 16 } as Record<number, number>)[i] ||
                n + 1,
            ),
      change: i >= 9 ? summary : "",
    });
  });
  for (let i = 0; i < 30; i++) {
    let b = d.items[i % 18];
    d.items.push({
      ...blank,
      id: "w" + i,
      user: users[(i + 5) % 25],
      date: b.date,
      topic: true,
      title:
        (i < 18 ? "What could replace " : "Where can I find used ") +
        b.materials.split(",")[0].toLowerCase() +
        "?",
      summary:
        "I’m working on a variation of " +
        b.title +
        ". Any tips for sourcing locally?",
      category: b.category,
    });
  }
  d.items.forEach((b, i) => {
    for (let j = 0; j < 22 - (i % 17); j++)
      d.events.push({
        kind: "vote",
        id: b.id + "v" + j,
        target: b.id,
        user: users[(i + j + 1) % 25],
        date: b.date,
        body: "",
        ref: "",
      });
    for (let j = 0; j < (i % 5) + 2; j++)
      d.events.push({
        kind: "comment",
        id: b.id + "c" + j,
        target: b.id,
        user: users[(i + j + 4) % 25],
        date: b.date,
        body: (b.topic
          ? [
              "Try your local repair café.",
              "I’d ask a buy-nothing group.",
              "Our makerspace has a free bin.",
              "Could you share dimensions?",
              "I have extras in Portland.",
              "Try a school surplus sale.",
            ]
          : [
              "How did you source the " + b.materials.split(",")[0] + "?",
              "What would you change on a second pass?",
              "Adding this to my weekend list.",
              "Could you share a template?",
              "How long has it held up?",
              "I tried a smaller version.",
            ])[j],
        ref: "",
      });
  });
  return d;
}
