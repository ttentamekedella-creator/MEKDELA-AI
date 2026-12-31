import { Client, Account, Databases } from "react-native-appwrite";

const client = new Client()
  .setEndpoint("https://sgp.cloud.appwrite.io/v1")
  .setProject("6b3644b6000a65895aca");

export const account = new Account(client);
export const databases = new Databases(client);

export const DATABASE_ID = "6b364327001edd52a3af";
export const CHAT_COLLECTION_ID = "6b3643245410c95dbab0";

export default client;
