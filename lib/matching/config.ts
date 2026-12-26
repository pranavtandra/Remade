export const weights = {
  description: 0.3,
  stack: 0.2,
  purpose: 0.25,
  title: 0.1,
  tags: 0.1,
  category: 0.05,
};
export const reuseWeights = {
  ...weights,
  description: 0.2,
  stack: 0.4,
  purpose: 0.25,
  title: 0.05,
  tags: 0.1,
  category: 0,
};
export const thresholds = {
  minimum: 0.58,
  strong: 0.7,
  veryStrong: 0.85,
  candidates: 150,
};
