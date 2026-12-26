const labels = new Map(
  "ESP32,JavaScript,TypeScript,React,Python,Arduino,Raspberry Pi,Node.js,Next.js,C++,C#,LiDAR,YOLO,LED,USB,GPS,SQL,OpenCV,WiFi,MQTT,Linux,Android,iOS,Windows"
    .split(",")
    .map((s) => [s.toLowerCase(), s]),
);
export function list(words: string[]) {
  return new Intl.ListFormat("en").format(
    words.slice(0, 3).map((t) => labels.get(t) || t),
  );
}
export function explain(purpose: string[], terms: string[], stack: string[]) {
  return purpose.length
    ? "Shared focus on " + list(purpose) + "."
    : terms.length
      ? "Both mention " + list(terms) + "."
      : "Shared technology includes " + list(stack) + ".";
}
