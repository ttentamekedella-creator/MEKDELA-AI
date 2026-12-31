import { Client, Account, Databases, ID, Query } from "react-native-appwrite";

const client = new Client()
  .setEndpoint("https://sgp.cloud.appwrite.io/v1")
  .setProject("6b3644b6000a65895aca");

export const account = new Account(client);
export const databases = new Databases(client);

export const DATABASE_ID = "6b364327001edd52a3af";

export const CHAT_COLLECTION_ID = "6b36653500254a760ea2";

// ማህደር ውስጥ መልዕክት ማስቀመጥ
export async function saveMessage(userId, message, role) {
  return await databases.createDocument(
    DATABASE_ID,
    CHAT_COLLECTION_ID,
    ID.unique(),
    {
      userId,
      message,
      role,
      createdAt: new Date().toISOString()
    }
  );
}

// የቻት ታሪክ ማምጣት
export async function getMessages(userId) {
  return await databases.listDocuments(
    DATABASE_ID,
    CHAT_COLLECTION_ID,
    [
      Query.equal("userId", userId),
      Query.orderAsc("createdAt"),
      Query.limit(100)
    ]
  );
}
