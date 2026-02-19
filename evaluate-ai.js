import fs from "fs";
import path from "path";
import { classifyComplaintWithAI } from "./ai-service.js";

const DATASET_PATH = "./images";

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function evaluate() {
  let total = 0;
  let correct = 0;

  const categories = fs.readdirSync(DATASET_PATH);

  for (const category of categories) {
    const folderPath = path.join(DATASET_PATH, category);
    const files = fs.readdirSync(folderPath);

    for (const file of files) {
      const imagePath = path.join(folderPath, file);

      console.log(`Testing ${imagePath}`);

      const result = await classifyComplaintWithAI(
        undefined,
        "file://" + imagePath
      );

      console.log("Predicted:", result.category);
      console.log("Actual:", category);

      if (result.category === category) {
        correct++;
      }

      total++;

      // RATE LIMIT CONTROL (2 seconds delay)
      await sleep(2000);
    }
  }

  const accuracy = (correct / total) * 100;

  console.log("---------------");
  console.log("Total:", total);
  console.log("Correct:", correct);
  console.log("Accuracy:", accuracy.toFixed(2) + "%");
}

evaluate();
