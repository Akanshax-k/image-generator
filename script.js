require("dotenv").config();
const axios = require("axios");
const fs = require("fs");
const path = require("path");

const API_KEY = "4081c858255a4878509b132927bcdc816c4813240d4fa262bbd066eaea40dcb2"

const complaintTypes = [
  "Water Logging Flooding",
  "Water Shortage No Supply",
  "Garbage Collection Issue",
  "Illegal Garbage Dumping",
  "Road Damage Potholes",
  "Road Construction Issue",
  "Street Light Not Working",
  "Drainage Blockage Overflow",
  "Sewage Overflow",
  "Illegal Construction",
  "Encroachment on Public Property",
  "Noise Pollution in City",
  "Air Pollution in City",
  "Stray Animals on Road",
  "Fallen Tree Branch on Road",
  "Park Maintenance Issue",
  "Public Toilet Issue",
  "Traffic Signal Not Working",
  "Traffic Congestion in City",
  "Illegal Parking on Road",
  "Power Outage in Residential Area",
  "Mosquito Breeding Area",
  "Open Manhole on Road",
];

const downloadImage = async (url, filepath) => {
  const response = await axios({
    url,
    method: "GET",
    responseType: "stream",
  });

  return new Promise((resolve, reject) => {
    const writer = fs.createWriteStream(filepath);
    response.data.pipe(writer);
    writer.on("finish", resolve);
    writer.on("error", reject);
  });
};

const fetchImages = async (query) => {
  try {
    const response = await axios.get("https://serpapi.com/search", {
      params: {
        engine: "google_images",
        q: query,
        api_key: API_KEY,
        num: 10,
      },
    });

    return response.data.images_results || [];
  } catch (error) {
    console.error("Error fetching images:", error.message);
    return [];
  }
};

const main = async () => {
  for (const complaint of complaintTypes) {
    const folderName = complaint.replace(/\s+/g, "_");
    const folderPath = path.join(__dirname, "images", folderName);

    if (!fs.existsSync(folderPath)) {
      fs.mkdirSync(folderPath, { recursive: true });
    }

    console.log(`Fetching images for: ${complaint}`);

    const images = await fetchImages(`${complaint} real city problem`);

    for (let i = 0; i < Math.min(3, images.length); i++) {
      const imageUrl = images[i].original;
      const imagePath = path.join(folderPath, `${i + 1}.jpg`);

      try {
        await downloadImage(imageUrl, imagePath);
        console.log(`Downloaded: ${imagePath}`);
      } catch (err) {
        console.log("Failed to download image:", err.message);
      }
    }
  }
};

main();
