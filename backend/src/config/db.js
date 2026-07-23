const mongoose = require("mongoose");

async function connectDB() {
  const uri = process.env.MONGO_URI || "";
  mongoose.set("strictQuery", true);

  const maxRetries = 10;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await mongoose.connect(uri);
      console.log(`[db] connected to MongoDB (${uri})`);
      return;
    } catch (err) {
      console.error(`[db] connection attempt ${attempt}/${maxRetries} failed: ${err.message}`);
      if (attempt === maxRetries) throw err;
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

module.exports = { connectDB };
