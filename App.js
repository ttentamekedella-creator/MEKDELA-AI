import React, { useState, useEffect, useRef } from "react";
import {
  SafeAreaView, View, Text, TextInput, ScrollView,
  TouchableOpacity, StyleSheet, ActivityIndicator,
  KeyboardAvoidingView, Platform, Alert, Image
} from "react-native";

import { auth, database } from "./firebase";
import {
  onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, signOut
} from "firebase/auth";
import {
  ref, push, set, onValue, remove
} from "firebase/database";

import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as Speech from "expo-speech";

// MEKDELA AI BACKEND
const BACKEND_URL = "https://mekdela-ai.onrender.com";
const TEXT_MODEL = "openai/gpt-oss-120b";
const VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";

const BLUE = "#0756A8";

const TOOLS = [
  "General AI", "Education", "Medical Information",
  "Laboratory", "Translation", "Programming",
  "Science", "Mathematics", "Writing", "Business",
  "Research", "Document Analysis", "Image Analysis",
  "Personal Assistant", "Technology"
];

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [register, setRegister] = useState(false);

  const [screen, setScreen] = useState("home");
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [thinking, setThinking] = useState(false);
  const [tool, setTool] = useState("General AI");
  const [history, setHistory] = useState([]);
  const [chatId, setChatId] = useState(null);

  const [notes, setNotes] = useState([]);
  const [note, setNote] = useState("");

  const [image, setImage] = useState(null);
  const [document, setDocument] = useState(null);

  const scrollRef = useRef(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, u => {
      setUser(u);
      setLoading(false);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!user) return;
    return onValue(
      ref(database, `mekdellaAI/${user.uid}/chats`),
      snap => {
        const data = snap.val() || {};
        const list = Object.entries(data).map(([id, value]) => ({
          id, ...value
        }));
        list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        setHistory(list);
      }
    );
  }, [user]);

  useEffect(() => {
    if (!user) return;
    return onValue(
      ref(database, `mekdellaAI/${user.uid}/notes`),
      snap => {
        const data = snap.val() || {};
        setNotes(Object.entries(data).map(([id, value]) => ({
          id, ...value
        })));
      }
    );
  }, [user]);

  const login = async () => {
    try {
      if (!email.trim() || !password) {
        Alert.alert("Login", "Email እና Password አስገባ።");
        return;
      }
      if (register) {
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (e) {
      Alert.alert("Login Error", e.message);
    }
  };

  const newChat = () => {
    setMessages([]);
    setChatId(null);
    setTool("General AI");
    setImage(null);
    setDocument(null);
    setScreen("home");
  };

  const openChat = chat => {
    setChatId(chat.id);
    setMessages(chat.messages || []);
    setScreen("home");
  };

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.65,
        base64: true
      });

      if (!result.canceled && result.assets?.length) {
        const asset = result.assets[0];
        setImage({
          uri: asset.uri,
          base64: asset.base64,
          mimeType: asset.mimeType || "image/jpeg"
        });
        setDocument(null);
      }
    } catch (e) {
      Alert.alert("Image Error", e.message);
    }
  };

  const takePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Camera", "የካሜራ ፈቃድ ያስፈልጋል።");
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        quality: 0.65,
        base64: true
      });

      if (!result.canceled && result.assets?.length) {
        const asset = result.assets[0];
        setImage({
          uri: asset.uri,
          base64: asset.base64,
          mimeType: asset.mimeType || "image/jpeg"
        });
        setDocument(null);
      }
    } catch (e) {
      Alert.alert("Camera Error", e.message);
    }
  };

  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          "application/pdf",
          "application/msword",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "application/vnd.ms-excel",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "text/plain"
        ],
        copyToCacheDirectory: true
      });

      if (!result.canceled && result.assets?.length) {
        setDocument(result.assets[0]);
        setImage(null);
        Alert.alert(
          "File Selected",
          result.assets[0].name + "\nፋይሉ ተመርጧል።"
        );
      }
    } catch (e) {
      Alert.alert("File Error", e.message);
    }
  };

  // AI REQUEST THROUGH SECURE BACKEND
  const askAI = async (
    question,
    currentMessages = messages,
    selectedImage = null
  ) => {
    const historyMessages = currentMessages.slice(-10)
      .filter(m => m.text)
      .map(m => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: m.text
      }));

    let userContent = question;

    if (selectedImage?.base64) {
      userContent = [
        {
          type: "text",
          text: question || "Describe and analyze this image in detail."
        },
        {
          type: "image_url",
          image_url: {
            url: `data:${selectedImage.mimeType};base64,${selectedImage.base64}`
          }
        }
      ];
    }

    const chatMessages = [
      {
        role: "system",
        content:
          "You are MEKDELA AI, created by Takele Wagaw. " +
          "Help users in Amharic and English. " +
          "Be accurate, intelligent, clear and helpful. " +
          "Selected mode: " + tool + ". " +
          "For medical and laboratory subjects provide educational information, " +
          "explain limitations and never claim to diagnose a patient. " +
          "Never invent facts or claim actions you did not perform."
      },
      ...historyMessages,
      { role: "user", content: userContent }
    ];

    try {
      const response = await fetch(`${BACKEND_URL}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: selectedImage ? VISION_MODEL : TEXT_MODEL,
          messages: chatMessages
        })
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "MEKDELA AI Backend request failed");
      }

      return data.reply || "ምላሽ አልተገኘም።";
    } catch (e) {
      Alert.alert("AI Error", e.message);
      return null;
    }
  };

  const saveConversation = async finalMessages => {
    if (!user) return;

    let id = chatId;
    if (!id) {
      const newRef = push(ref(database, `mekdellaAI/${user.uid}/chats`));
      id = newRef.key;
      setChatId(id);
    }

    await set(
      ref(database, `mekdellaAI/${user.uid}/chats/${id}`),
      {
        title: (
          finalMessages.find(m => m.role === "user")?.text || "New Chat"
        ).slice(0, 60),
        messages: finalMessages,
        updatedAt: Date.now()
      }
    );
  };

  const sendMessage = async () => {
    const q = message.trim();
    if ((!q && !image && !document) || thinking) return;

    if (document) {
      Alert.alert(
        "Document Analysis",
        "ፋይሉ ተመርጧል። ይህ ስሪት የፋይሉን ይዘት በቀጥታ አያነብም።"
      );
      return;
    }

    const question = q || "ይህን ፎቶ ተመልከትና በዝርዝር አብራራልኝ።";

    const userMsg = {
      role: "user",
      text: question,
      time: Date.now(),
      imageUri: image?.uri || null
    };

    const updated = [...messages, userMsg];
    setMessages(updated);
    setMessage("");
    setThinking(true);

    const selectedImage = image;
    setImage(null);
    setDocument(null);

    try {
      const answer = await askAI(question, messages, selectedImage);
      if (!answer) return;

      const assistantMsg = {
        role: "assistant",
        text: answer,
        time: Date.now()
      };

      const finalMessages = [...updated, assistantMsg];
      setMessages(finalMessages);
      await saveConversation(finalMessages);
    } catch (e) {
      Alert.alert("Error", e.message);
    } finally {
      setThinking(false);
    }
  };

  const speak = text => {
    if (!text) return;
    Speech.stop();
    Speech.speak(text, {
      language: "am-ET",
      rate: 0.9
    });
  };

  const deleteChat = id => {
    Alert.alert("Delete Chat", "ውይይቱን ማጥፋት ይፈልጋሉ?", [
      { text: "Cancel" },
      {
        text: "Delete",
        onPress: async () => {
          try {
            await remove(ref(database, `mekdellaAI/${user.uid}/chats/${id}`));
            if (chatId === id) newChat();
          } catch (e) {
            Alert.alert("Error", e.message);
          }
        }
      }
    ]);
  };

  const saveNote = async () => {
    if (!note.trim()) return;
    try {
      const n = push(ref(database, `mekdellaAI/${user.uid}/notes`));
      await set(n, {
        text: note.trim(),
        createdAt: Date.now()
      });
      setNote("");
      Alert.alert("Success", "Note Saved");
    } catch (e) {
      Alert.alert("Error", e.message);
    }
  };

  const deleteNote = async id => {
    try {
      await remove(ref(database, `mekdellaAI/${user.uid}/notes/${id}`));
    } catch (e) {
      Alert.alert("Error", e.message);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={BLUE} />
        <Text>MEKDELLA AI Loading...</Text>
      </View>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.login}>
          <Text style={styles.logo}>MEKDELLA AI</Text>
          <Text style={styles.subtitle}>Your Intelligent Assistant</Text>

          <TextInput
            style={styles.input}
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          <TextInput
            style={styles.input}
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          <TouchableOpacity style={styles.button} onPress={login}>
            <Text style={styles.buttonText}>
              {register ? "Create Account" : "Login"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setRegister(!register)}>
            <Text style={styles.link}>
              {register ? "Login Instead" : "Create New Account"}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>MEKDELLA AI</Text>
        <TouchableOpacity onPress={() => signOut(auth)}>
          <Text style={styles.headerAction}>Logout</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.tabs}>
        {[
          ["home", "Chat"],
          ["tools", "Tools"],
          ["history", "History"],
          ["notes", "Notes"]
        ].map(([id, label]) => (
          <TouchableOpacity
            key={id}
            onPress={() => setScreen(id)}
            style={[styles.tab, screen === id && styles.activeTab]}
          >
            <Text
              style={[
                styles.tabText,
                screen === id && styles.activeTabText
              ]}
            >
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {screen === "home" && (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.toolBar}>
            <Text style={styles.smallText}>Mode: {tool}</Text>
            <TouchableOpacity onPress={newChat}>
              <Text style={styles.link}>+ New Chat</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            ref={scrollRef}
            style={styles.chatArea}
            onContentSizeChange={() =>
              scrollRef.current?.scrollToEnd({ animated: true })
            }
          >
            {messages.length === 0 && (
              <View style={styles.welcome}>
                <Text style={styles.logo}>MEKDELLA AI</Text>
                <Text style={styles.subtitle}>ምን ልርዳዎት?</Text>
              </View>
            )}

            {messages.map((m, i) => (
              <View
                key={i}
                style={[
                  styles.message,
                  m.role === "user"
                    ? styles.userMessage
                    : styles.aiMessage
                ]}
              >
                <Text style={styles.messageRole}>
                  {m.role === "user" ? "You" : "MEKDELLA AI"}
                </Text>

                {m.imageUri && (
                  <Image
                    source={{ uri: m.imageUri }}
                    style={styles.chatImage}
                  />
                )}

                <Text style={styles.messageText}>{m.text}</Text>

                {m.role === "assistant" && (
                  <TouchableOpacity onPress={() => speak(m.text)}>
                    <Text style={styles.link}>🔊 Listen</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}

            {thinking && (
              <ActivityIndicator color={BLUE} size="large" />
            )}
          </ScrollView>

          {image && (
            <View style={styles.attachment}>
              <Image source={{ uri: image.uri }} style={styles.preview} />
              <TouchableOpacity onPress={() => setImage(null)}>
                <Text style={{ color: "red" }}>Remove</Text>
              </TouchableOpacity>
            </View>
          )}

          {document && (
            <View style={styles.attachment}>
              <Text style={styles.smallText}>📄 {document.name}</Text>
              <TouchableOpacity onPress={() => setDocument(null)}>
                <Text style={{ color: "red" }}>Remove</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.attachButton}
              onPress={pickImage}
            >
              <Text style={styles.actionText}>🖼 Photo</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.attachButton}
              onPress={takePhoto}
            >
              <Text style={styles.actionText}>📷 Camera</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.attachButton}
              onPress={pickDocument}
            >
              <Text style={styles.actionText}>📄 File</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.inputArea}>
            <TextInput
              style={styles.chatInput}
              placeholder="Ask MEKDELA AI..."
              value={message}
              onChangeText={setMessage}
              multiline
            />

            <TouchableOpacity
              style={styles.sendButton}
              onPress={sendMessage}
              disabled={thinking}
            >
              <Text style={styles.buttonText}>Send</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      )}

      {screen === "tools" && (
        <ScrollView style={styles.page}>
          <Text style={styles.sectionTitle}>AI Tools</Text>

          {TOOLS.map(item => (
            <TouchableOpacity
              key={item}
              style={styles.listItem}
              onPress={() => {
                setTool(item);
                setScreen("home");
              }}
            >
              <Text style={styles.listText}>{item}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {screen === "history" && (
        <ScrollView style={styles.page}>
          <Text style={styles.sectionTitle}>Chat History</Text>

          {history.map(chat => (
            <View key={chat.id} style={styles.historyItem}>
              <TouchableOpacity
                style={{ flex: 1 }}
                onPress={() => openChat(chat)}
              >
                <Text style={styles.listText}>
                  {chat.title || "New Chat"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => deleteChat(chat.id)}>
                <Text style={{ color: "red" }}>Delete</Text>
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      )}

      {screen === "notes" && (
        <ScrollView style={styles.page}>
          <Text style={styles.sectionTitle}>My Notes</Text>

          <TextInput
            style={styles.input}
            placeholder="Write your note..."
            value={note}
            onChangeText={setNote}
            multiline
          />

          <TouchableOpacity style={styles.button} onPress={saveNote}>
            <Text style={styles.buttonText}>Save Note</Text>
          </TouchableOpacity>

          {notes.map(n => (
            <View key={n.id} style={styles.listItem}>
              <Text style={styles.listText}>{n.text}</Text>
              <TouchableOpacity onPress={() => deleteNote(n.id)}>
                <Text style={{ color: "red" }}>Delete</Text>
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F2F6FC"
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center"
  },
  login: {
    flex: 1,
    justifyContent: "center",
    padding: 25
  },
  logo: {
    fontSize: 30,
    fontWeight: "bold",
    color: BLUE,
    textAlign: "center"
  },
  subtitle: {
    fontSize: 17,
    color: "#718096",
    textAlign: "center",
    marginVertical: 15
  },
  input: {
    backgroundColor: "white",
    padding: 15,
    borderRadius: 12,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: "#DCE5F0"
  },
  button: {
    backgroundColor: BLUE,
    padding: 15,
    borderRadius: 12,
    alignItems: "center",
    marginVertical: 10
  },
  buttonText: {
    color: "white",
    fontWeight: "bold"
  },
  link: {
    color: BLUE,
    textAlign: "center",
    padding: 8,
    fontWeight: "bold"
  },
  header: {
    backgroundColor: BLUE,
    padding: 18,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  headerTitle: {
    color: "white",
    fontSize: 21,
    fontWeight: "bold"
  },
  headerAction: {
    color: "white"
  },
  tabs: {
    flexDirection: "row",
    backgroundColor: "white",
    justifyContent: "space-around"
  },
  tab: {
    padding: 13
  },
  activeTab: {
    borderBottomWidth: 3,
    borderBottomColor: BLUE
  },
  tabText: {
    color: "#718096"
  },
  activeTabText: {
    color: BLUE,
    fontWeight: "bold"
  },
  toolBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 12
  },
  smallText: {
    color: "#718096"
  },
  chatArea: {
    flex: 1,
    padding: 12
  },
  welcome: {
    paddingVertical: 70
  },
  message: {
    padding: 13,
    borderRadius: 13,
    marginVertical: 6,
    maxWidth: "90%"
  },
  userMessage: {
    alignSelf: "flex-end",
    backgroundColor: "#DCEBFA"
  },
  aiMessage: {
    alignSelf: "flex-start",
    backgroundColor: "white"
  },
  messageRole: {
    color: BLUE,
    fontWeight: "bold",
    marginBottom: 6
  },
  messageText: {
    color: "#172B4D",
    fontSize: 15,
    lineHeight: 23
  },
  inputArea: {
    flexDirection: "row",
    padding: 10,
    backgroundColor: "white",
    alignItems: "center"
  },
  chatInput: {
    flex: 1,
    backgroundColor: "#F2F6FC",
    borderRadius: 12,
    padding: 12,
    maxHeight: 110
  },
  sendButton: {
    backgroundColor: BLUE,
    padding: 15,
    borderRadius: 10,
    marginLeft: 7
  },
  page: {
    flex: 1,
    padding: 15
  },
  sectionTitle: {
    fontSize: 21,
    fontWeight: "bold",
    color: BLUE,
    marginBottom: 15
  },
  listItem: {
    backgroundColor: "white",
    padding: 15,
    borderRadius: 12,
    marginVertical: 5
  },
  listText: {
    color: "#172B4D",
    fontSize: 15
  },
  historyItem: {
    backgroundColor: "white",
    padding: 15,
    borderRadius: 12,
    marginVertical: 5,
    flexDirection: "row",
    alignItems: "center"
  },
  actionRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    backgroundColor: "white",
    paddingVertical: 8
  },
  attachButton: {
    backgroundColor: "#E5EFFA",
    padding: 9,
    borderRadius: 9
  },
  actionText: {
    color: BLUE,
    fontWeight: "bold",
    fontSize: 12
  },
  attachment: {
    backgroundColor: "white",
    padding: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  preview: {
    width: 65,
    height: 65,
    borderRadius: 8
  },
  chatImage: {
    width: 190,
    height: 190,
    borderRadius: 10,
    marginVertical: 7
  }
});
