"use strict";

const fs = require("node:fs");
const path = require("node:path");
const mongoose = require("mongoose");

function loadEnvFile() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator < 1) continue;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile();

const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB_NAME = process.env.MAYTRAVEL_DB_NAME || process.env.MONGODB_DB_NAME || "may_travel";

const products = [
  {
    id: "ferrari-296-gtb",
    name: "Ferrari 296 GTB Assetto Fiorano",
    price: 1290000,
    note: "Mô hình Ferrari 296 GTB tỉ lệ 1:18 với phối màu đỏ thể thao.",
    category: "Siêu xe",
    categoryLabel: "Ferrari · 1:18",
    badge: "NỔI BẬT",
  },
  {
    id: "mercedes-g65",
    name: "Mercedes-AMG G 65",
    price: 1490000,
    note: "SUV Mercedes-AMG dáng vuông mạnh mẽ, hoàn thiện tỉ lệ 1:18.",
    category: "SUV hạng sang",
    categoryLabel: "Mercedes-AMG · 1:18",
    badge: "",
  },
  {
    id: "ferrari-488-gtb",
    name: "Ferrari 488 GTB",
    price: 1190000,
    note: "Siêu xe Ferrari 488 GTB màu đỏ, phù hợp trưng bày và sưu tầm.",
    category: "Siêu xe",
    categoryLabel: "Ferrari · 1:18",
    badge: "ĐƯỢC YÊU THÍCH",
  },
  {
    id: "ferrari-daytona-sp3",
    name: "Ferrari Daytona SP3",
    price: 2290000,
    note: "Mẫu Ferrari Daytona SP3 thuộc dòng Icona với thiết kế mui trần.",
    category: "Siêu xe",
    categoryLabel: "Ferrari · 1:18",
    badge: "CAO CẤP",
  },
  {
    id: "lamborghini-reventon",
    name: "Lamborghini Reventon",
    price: 1490000,
    note: "Reventon màu xám mờ với tạo hình góc cạnh lấy cảm hứng hàng không.",
    category: "Siêu xe",
    categoryLabel: "Lamborghini · 1:18",
    badge: "",
  },
  {
    id: "audi-r8-spyder-red",
    name: "Audi R8 Spyder V10 Plus · Đỏ",
    price: 1290000,
    note: "Audi R8 Spyder mui trần màu đỏ, mô phỏng tỉ lệ 1:18.",
    category: "Xe thể thao",
    categoryLabel: "Audi · 1:18",
    badge: "",
  },
  {
    id: "mercedes-f1-w07",
    name: "Mercedes F1 W07 Hybrid · Nico Rosberg",
    price: 1790000,
    note: "Mô hình xe đua Mercedes F1 W07 Hybrid với màu bạc và xanh Petronas.",
    category: "Xe đua",
    categoryLabel: "Mercedes · Formula 1",
    badge: "XE ĐUA",
  },
  {
    id: "audi-r8-spyder-yellow",
    name: "Audi R8 Spyder V10 · Vàng",
    price: 1290000,
    note: "Audi R8 Spyder mui trần màu vàng nổi bật, mô phỏng tỉ lệ 1:18.",
    category: "Xe thể thao",
    categoryLabel: "Audi · 1:18",
    badge: "MÀU SẮC NỔI BẬT",
  },
  {
    id: "porsche-904-gts",
    name: "Porsche 904 GTS · American Challenge",
    price: 1590000,
    note: "Mẫu Porsche 904 GTS cổ điển với số đua 50 và phối màu bạc.",
    category: "Xe cổ điển",
    categoryLabel: "Porsche · 1:18",
    badge: "",
  },
  {
    id: "porsche-911-gt3-2022",
    name: "Porsche 911 GT3 2022",
    price: 1390000,
    note: "Porsche 911 GT3 màu đen với cánh gió sau và dáng xe hiệu năng cao.",
    category: "Xe thể thao",
    categoryLabel: "Porsche · 1:18",
    badge: "BÁN CHẠY",
  },
  {
    id: "porsche-911-rwb-964",
    name: "Porsche 911 RWB 964 · Aoki",
    price: 1690000,
    note: "Porsche 911 RWB 964 với bộ widebody, cánh gió lớn và họa tiết hoa.",
    category: "Xe độ",
    categoryLabel: "Porsche · 1:18",
    badge: "BẢN ĐỘC ĐÁO",
  },
  {
    id: "maybach-s600",
    name: "Mercedes-Maybach S 600",
    price: 2490000,
    note: "Sedan Maybach màu đen với phong cách sang trọng và nội thất rộng rãi.",
    category: "Sedan hạng sang",
    categoryLabel: "Mercedes-Maybach · 1:18",
    badge: "CAO CẤP",
  },
  {
    id: "lamborghini-revuelto",
    name: "Lamborghini Revuelto",
    price: 1690000,
    note: "Siêu xe Lamborghini Revuelto màu xanh lá với đường nét khí động học.",
    category: "Siêu xe",
    categoryLabel: "Lamborghini · 1:18",
    badge: "MỚI",
  },
  {
    id: "lamborghini-sian-fkp37",
    name: "Lamborghini Sian FKP 37",
    price: 1890000,
    note: "Lamborghini Sian phối màu đen-vàng, đi kèm các chi tiết mở.",
    category: "Siêu xe",
    categoryLabel: "Lamborghini · 1:18",
    badge: "",
  },
  {
    id: "audi-a4l-2020",
    name: "Audi A4L 2020",
    price: 1190000,
    note: "Sedan Audi A4L màu xám với kiểu dáng hiện đại và thanh lịch.",
    category: "Sedan",
    categoryLabel: "Audi · 1:18",
    badge: "",
  },
];

const flowerSchema = new mongoose.Schema({}, { strict: false, collection: "flowers" });
const Flower = mongoose.model("FlowerSeed", flowerSchema);
const legacyFlowerIds = ["sunflower", "tulip", "pink-rose", "red-rose"];

async function seedFlowers() {
  if (!MONGODB_URI) {
    throw new Error("Thiếu MONGODB_URI. Hãy cấu hình BACKEND/.env để kết nối MongoDB.");
  }

  await mongoose.connect(MONGODB_URI, {
    dbName: MONGODB_DB_NAME,
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 8000,
  });

  const result = await Flower.bulkWrite(
    products.map((product) => ({
      updateOne: {
        filter: { id: product.id },
        update: { $setOnInsert: product },
        upsert: true,
      },
    })),
  );
  const removedLegacyFlowers = await Flower.deleteMany({ id: { $in: legacyFlowerIds } });

  console.log(
    `Đã thêm ${result.upsertedCount} mẫu xe mới; xóa ${removedLegacyFlowers.deletedCount} mẫu hoa demo cũ; giữ nguyên ${products.length - result.upsertedCount} mẫu xe đã có.`,
  );
}

seedFlowers()
  .catch((error) => {
    console.error("Không thể thêm mẫu xe vào MongoDB:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
