import { Client, Account, Databases, ID } from "react-native-appwrite";

const client = new Client()
  .setEndpoint("https://sgp.cloud.appwrite.io/v1")
  .setProject("6b3644b6000a65895aca");

export const account = new Account(client);
export const databases = new Databases(client);
export const ID_GENERATOR = ID;

export const DATABASE_ID = "6b364f7b0033379e9c10";

export const CHAT_COLLECTION_ID = "chats";

export default client;
