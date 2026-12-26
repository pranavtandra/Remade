const domains: Record<string, RegExp> = {
  "plant irrigation": /irrigation|plant water|water garden|soil moisture.*pump/,
  agriculture: /irrigation|garden|crop|farm|soil moisture|greenhouse/,
  "environmental monitoring":
    /air quality|weather|humidity|pollution|soil moisture|temperature.*monitor/,
  "home automation": /home automation|smart light|smart lock|automate.*home/,
  "assistive communication":
    /sign language|speech synthesis|speech recognition|nonverbal|communication aid/,
  accessibility:
    /accessible|blind|deaf|screen reader|braille|disability|sign language/,
  education: /student|classroom|learners?|teach|lesson|education|tutor/,
  "energy optimization":
    /energy efficiency|solar panel|power consumption|energy sav/,
  "waste reduction": /waste reduction|recycl|compost|repurpose|landfill/,
  robotics: /robot|rover|servo|drone/,
  "autonomous navigation":
    /autonomous navigation|obstacle avoidance|path plann|navigate/,
  "computer vision":
    /computer vision|object detection|yolo|opencv|image classification/,
  "data visualization": /dashboard|chart|data visualization|graph data/,
  "developer productivity":
    /developer|continuous integration|debug|code review|lint|developer tool/,
  healthcare: /patient|health|medical|medication|heart rate|hospital/,
  "community support": /volunteer|donation|mutual aid|food bank|neighbo/,
  "hardware repurposing":
    /repurpose.*(computer|laptop|phone|hardware|tablet|desktop)|salvag/,
  "network storage": /network storage|file server|backup server/,
};
export function classify(words: string[]) {
  const text = words.join(" ");
  return new Set(Object.keys(domains).filter((k) => domains[k].test(text)));
}
