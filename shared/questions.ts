// Questions written ahead of time, one or two per mistake. Used when Claude is off, over budget, or fails the guard.
import { parseLine } from "./algebra";
import type { Diagnosis, Kind } from "./diagnose";

export const WRITTEN: Record<Kind, [string, string]> = {
  "distribute-sign": ["Look at the number in front of the parentheses, sign included. What does it do to each term inside?", "What sign do you get when a negative multiplies a negative, and where does that happen here?"],
  "distribute-part": ["How many terms are inside the parentheses, and how many of them did you multiply?", "If you drew an arrow from the outside number to each term inside, which arrow is missing in your line?"],
  "move-sign": ["One term changed sides here. What did you do to both sides to make that happen?", "Try a check: what operation undoes that term, and what does it do to the other side?"],
  "one-side": ["What did you do to the left side, and what did you do to the right side?", "Picture a balance scale. Which side did you change, and is it still level?"],
  "unlike-terms": ["Which terms in the line above have the variable, and which are plain numbers?", "If the variable stood for a bag of marbles, could you add loose marbles to the number of bags?"],
  "combine-sign": ["Read the like terms again with the sign in front of each one. What are you adding, and what are you subtracting?", "Which sign belongs to the second like term, and did it come with it into your line?"],
  "scale-part": ["When you multiplied or divided, which terms did it reach, and which did it miss?", "Circle every term in the line above. Did the same thing happen to all of them?"],
  "wrong-inverse": ["What is happening to the variable in the line above, and what operation undoes that?", "If you put your value back into the line above, do both sides match?"],
  "divide-sign": ["What sign is on the number next to the variable, and did it come along when you divided?", "If you put your value back into the line above, what sign does the left side have?"],
  arithmetic: ["The idea may be right. Can you redo the arithmetic in this line, one side at a time?", "Which number changed between the last line and this one, and how did you get it?"],
  other: ["What did you do to get from the line above to this one, in your own words?", "Did you do the same thing to both sides between these two lines?"],
};

/** For a wrong last step that is a claim, such as "no solution", instead of an equation. */
export const WRITTEN_CLAIM: [string, string] = ["Try a few different numbers for the variable in the line above. How do the two sides compare each time?", "What do the two sides of the line above tell you about which numbers would work?"];

export function prepared(line: string, diagnosis: Diagnosis | null, asked: number): string {
  const pair = parseLine(line).kind === "equation" ? WRITTEN[diagnosis?.kind ?? "other"] : WRITTEN_CLAIM;
  return pair[Math.min(asked, 1)];
}
