import { BatchWriteCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, TABLE } from "../../amplify/shared/lib";
import { keys } from "../../amplify/shared/keys";
import { encodeGeo } from "../../amplify/shared/geo";

const now = new Date().toISOString();

const items = [
  {
    ...keys.cp("cp_01J9A"),
    entityType: "CollectionPoint",
    collectionPointId: "cp_01J9A",
    name: "Connaught Place Collection Hub",
    address: "Block F, Connaught Place, New Delhi 110001",
    lat: 28.6315,
    lng: 77.2167,
    geohash5: encodeGeo(28.6315, 77.2167),
    isActive: true,
    GSI4PK: `GEO#${encodeGeo(28.6315, 77.2167)}`,
    GSI4SK: "CP#cp_01J9A",
    version: 1,
    createdAt: now,
    updatedAt: now,
  },
  {
    ...keys.stock("cp_01J9A", "BLANKET"),
    entityType: "Stock",
    collectionPointId: "cp_01J9A",
    itemType: "BLANKET",
    totalReceived: 60,
    availableQuantity: 60,
    reservedQuantity: 0,
    dispatchedQuantity: 0,
    updatedAt: now,
  },
  {
    ...keys.stock("cp_01J9A", "JACKET"),
    entityType: "Stock",
    collectionPointId: "cp_01J9A",
    itemType: "JACKET",
    totalReceived: 30,
    availableQuantity: 30,
    reservedQuantity: 0,
    dispatchedQuantity: 0,
    updatedAt: now,
  },
  {
    ...keys.stock("cp_01J9A", "SWEATER"),
    entityType: "Stock",
    collectionPointId: "cp_01J9A",
    itemType: "SWEATER",
    totalReceived: 20,
    availableQuantity: 20,
    reservedQuantity: 0,
    dispatchedQuantity: 0,
    updatedAt: now,
  },
  {
    ...keys.stock("cp_01J9A", "SOCKS"),
    entityType: "Stock",
    collectionPointId: "cp_01J9A",
    itemType: "SOCKS",
    totalReceived: 25,
    availableQuantity: 25,
    reservedQuantity: 0,
    dispatchedQuantity: 0,
    updatedAt: now,
  },
  {
    ...keys.shelter("sh_01J9C"),
    entityType: "Shelter",
    shelterId: "sh_01J9C",
    name: "Yamuna Pushta Night Shelter",
    address: "Near Yamuna Pushta, Delhi 110006",
    contactPhone: "+91-98100-00144",
    contactEmail: "shelter@example.org",
    lat: 28.6675,
    lng: 77.2285,
    geohash5: encodeGeo(28.6675, 77.2285),
    isActive: true,
    GSI4PK: `GEO#${encodeGeo(28.6675, 77.2285)}`,
    GSI4SK: "SHELTER#sh_01J9C",
    version: 1,
    createdAt: now,
    updatedAt: now,
  },
  {
    ...keys.donor("don_01J9G"),
    entityType: "Donor",
    donorId: "don_01J9G",
    name: "Priya Verma",
    phone: "+91-98100-00231",
    email: "priya@example.org",
    address: "B-14, Saket, New Delhi 110017",
    lat: 28.5245,
    lng: 77.2066,
    geohash5: encodeGeo(28.5245, 77.2066),
    version: 1,
    createdAt: now,
    updatedAt: now,
  },
  {
    ...keys.volunteer("vol_01J9E"),
    entityType: "Volunteer",
    volunteerId: "vol_01J9E",
    name: "Aarav Sharma",
    phone: "+91-98100-00199",
    vehicleCapacityUnits: 40,
    remainingCapacity: 40,
    activeClaims: 0,
    activePickups: 0,
    maxActivePickups: 3,
    version: 1,
    createdAt: now,
    updatedAt: now,
  },
  {
    ...keys.volunteer("vol_01J9F"),
    entityType: "Volunteer",
    volunteerId: "vol_01J9F",
    name: "Rohan Mehta",
    phone: "+91-98100-00200",
    vehicleCapacityUnits: 40,
    remainingCapacity: 40,
    activeClaims: 0,
    activePickups: 0,
    maxActivePickups: 3,
    version: 1,
    createdAt: now,
    updatedAt: now,
  },
];

async function seed() {
  await ddb.send(
    new BatchWriteCommand({
      RequestItems: { [TABLE]: items.map((Item) => ({ PutRequest: { Item } })) },
    })
  );
  console.log(`Seeded ${items.length} Delhi records into ${TABLE}`);
}

seed().catch((e) => {
  console.error(e);
  process.exit(1);
});