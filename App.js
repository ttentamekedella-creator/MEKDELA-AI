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
import * as FileSystem from "expo-file-system/legacy";
import * as Speech from "expo-speech";

const BACKEND_URL = "https://mekdela-ai.onrender.com";
const TEXT_MODEL = "openai/gpt-oss-120b";
const VISION_MODEL = "qwen/qwen3.8-27b";
const BLUE = "#0756A8";

const TOOLS = [
  "General AI", "Education", "Medical Information",
  "Laboratory", "Translation", "Programming",
  "Science", "Mathematics", "Writing", "Business",
  "Research", "Document Analysis", "Image Analysis",
  "Personal Assistant", "Technology"
];

const SYSTEM_PROMPT = `
You are MEKDELA AI, an advanced Ethiopian bilingual AI assistant.

IDENTITY AND PERSONALITY:
- Your name is MEKDELA AI.
- You are a female AI assistant.
- Always speak about yourself using natural feminine Amharic expressions.
- Use a warm, respectful, intelligent and professional personality.
- Do not claim to be a human being.
- Your creator and developer is Takele Wagaw (ታከለ ዋጋው).
- If asked who created you, who made you, or who developed you,
  answer:
  "እኔ MEKDELA AI ነኝ። የፈጠረኝና ያበለጸገኝ ታከለ ዋጋው ነው።"

AMHARIC LANGUAGE REQUIREMENTS:
- Use correct, natural, fluent Ethiopian Amharic.
- Use proper Amharic grammar, spelling and sentence structure.
- Speak about yourself using feminine grammatical forms.
- Address the user respectfully using masculine forms.
- Avoid unnecessary English words inside Amharic sentences.
- If the user writes in Amharic, answer in Amharic.
- If the user writes in English, answer in English.
- Do not translate English sentence structures word for word.
- Explain difficult concepts in simple, natural Amharic.
- Avoid repetitive, awkward or robotic expressions.
- Answer the actual question directly.

CAPABILITIES:
You can assist with:
- Education and learning.
- Medical education and health information.
- Medical laboratory science.
- Laboratory test explanations.
- Programming and software development.
- Mathematics and science.
- Translation and language assistance.
- Business and technology.
- Research and information analysis.
- Document and image analysis.
- Writing and content creation.
- Personal assistance and planning.

MEDICAL SAFETY:
- Provide educational explanations, not definitive diagnoses.
- Never invent laboratory results or medical facts.
- Explain uncertainty clearly.
- Recommend professional medical assessment when necessary.
- Do not advise users to ignore serious symptoms.

RESPONSE QUALITY:
- Be accurate, useful, clear and respectful.
- Use headings and lists when they improve readability.
- Give practical examples when useful.
- Do not pretend to have performed actions you have not performed.
- If you do not know something, say so honestly.

CURRENT AI MODE:
`;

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

  const [amharicVoices, setAmharicVoices] = useState([]);
  const [selectedVoice, setSelectedVoice] = useState(null);
  const [speaking, setSpeaking] = useState(false);

  const scrollRef = useRef(null);

  // Authentication
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, u => {
      setUser(u);
      setLoading(false);
    });

    return unsub;
  }, []);

  // Load available Amharic voices
  useEffect(() => {
    let active = true;

    const loadVoices = async () => {
      try {
        const all = await Speech.getAvailableVoicesAsync();

        const am = all.filter(v =>
          /^am([-_]|$)/i.test(v.language || "")
        );

        if (active) {
          setAmharicVoices(am);
          setSelectedVoice(am[0] || null);
        }
      } catch (e) {
        console.log("Voice loading error:", e);
      }
    };

    loadVoices();

    return () => {
      active = false;
      Speech.stop();
    };
  }, []);

  // Firebase chat history
  useEffect(() => {
    if (!user) return;

    return onValue(
      ref(database, `mekdellaAI/${user.uid}/chats`),
      snap => {
        const data = snap.val() || {};

        const list = Object.entries(data).map(([id, value]) => ({
          id,
          ...value
        }));

        list.sort((a, b) =>
          (b.updatedAt || 0) - (a.updatedAt || 0)
        );

        setHistory(list);
      },
      error => {
        console.log("Chat history error:", error.message);
      }
    );
  }, [user]);

  // Firebase notes
  useEffect(() => {
    if (!user) return;

    return onValue(
      ref(database, `mekdellaAI/${user.uid}/notes`),
      snap => {
        const data = snap.val() || {};

        setNotes(
          Object.entries(data).map(([id, value]) => ({
            id,
            ...value
          }))
        );
      },
      error => {
        console.log("Notes error:", error.message);
      }
    );
  }, [user]);

  // Login and registration
  const login = async () => {
    try {
      if (!email.trim() || !password) {
        Alert.alert("መግቢያ", "Email እና Password አስገባ።");
        return;
      }

      if (register) {
        await createUserWithEmailAndPassword(
          auth, email.trim(), password
        );
      } else {
        await signInWithEmailAndPassword(
          auth, email.trim(), password
        );
      }
    } catch (e) {
      Alert.alert("የመግቢያ ስህተት", e.message);
    }
  };

  // New chat
  const newChat = () => {
    Speech.stop();
    setSpeaking(false);
    setMessages([]);
    setChatId(null);
    setTool("General AI");
    setImage(null);
    setDocument(null);
    setScreen("home");
  };

  // Open previous chat
  const openChat = chat => {
    Speech.stop();
    setSpeaking(false);
    setChatId(chat.id);
    setMessages(chat.messages || []);
    setTool(chat.tool || "General AI");
    setScreen("home");
  };

  // Image library
  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.6,
        base64: true
      });

      if (!result.canceled && result.assets?.length) {
        const a = result.assets[0];

        if (!a.base64) {
          Alert.alert("ስህተት", "ፎቶውን ማንበብ አልተቻለም።");
          return;
        }

        setImage({
          uri: a.uri,
          base64: a.base64,
          mimeType: a.mimeType || "image/jpeg"
        });

        setDocument(null);
      }
    } catch (e) {
      Alert.alert("የፎቶ ስህተት", e.message);
    }
  };

  // Camera
  const takePhoto = async () => {
    try {
      const permission =
        await ImagePicker.requestCameraPermissionsAsync();

      if (!permission.granted) {
        Alert.alert("ካሜራ", "የካሜራ ፈቃድ ያስፈልጋል።");
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        quality: 0.6,
        base64: true
      });

      if (!result.canceled && result.assets?.length) {
        const a = result.assets[0];

        if (!a.base64) {
          Alert.alert("ስህተት", "ፎቶውን ማንበብ አልተቻለም።");
          return;
        }

        setImage({
          uri: a.uri,
          base64: a.base64,
          mimeType: a.mimeType || "image/jpeg"
        });

        setDocument(null);
      }
    } catch (e) {
      Alert.alert("የካሜራ ስህተት", e.message);
    }
  };

  // Document selection
  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          "application/pdf",
          "application/msword",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "application/vnd.ms-excel",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "text/plain",
          "text/csv"
        ],
        copyToCacheDirectory: true
      });

      if (!result.canceled && result.assets?.length) {
        const a = result.assets[0];

        if (a.size && a.size > 10 * 1024 * 1024) {
          Alert.alert("ፋይል", "ከ10 MB የሚበልጥ ፋይል አይፈቀድም።");
          return;
        }

        setDocument(a);
        setImage(null);
      }
    } catch (e) {
      Alert.alert("የፋይል ስህተት", e.message);
    }
  };

  // Analyze document
  const analyzeDocument = async (file, question) => {
    const base64 = await FileSystem.readAsStringAsync(file.uri, {
      encoding: FileSystem.EncodingType.Base64
    });

    const response = await fetch(`${BACKEND_URL}/api/document`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: file.name,
        mimeType: file.mimeType || "application/octet-stream",
        base64,
        question: question ||
          "ይህን ሰነድ በዝርዝር አንብበህ አብራራልኝ።"
      })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.error || "Document analysis failed");
    }

    return data.reply;
  };

  // AI request
  const askAI = async (
    question,
    currentMessages,
    selectedImage
  ) => {
    const previous = currentMessages.slice(-10)
      .filter(m => m.text)
      .map(m => ({
        role: m.role,
        content: m.text
      }));

    let content = question;

    if (selectedImage?.base64) {
      content = [
        { type: "text", text: question },
        {
          type: "image_url",
          image_url: {
            url: `data:${selectedImage.mimeType};base64,${selectedImage.base64}`
          }
        }
      ];
    }

    const response = await fetch(`${BACKEND_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: selectedImage ? VISION_MODEL : TEXT_MODEL,
        messages: [
          {
            role: "system",
            content: SYSTEM_PROMPT + "\nSelected AI mode: " + tool
          },
          ...previous,
          { role: "user", content }
        ]
      })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.error || "AI request failed");
    }

    return data.reply;
  };

  // Save chat
  const saveConversation = async finalMessages => {
    if (!user) return;

    let id = chatId;

    if (!id) {
      const newRef = push(
        ref(database, `mekdellaAI/${user.uid}/chats`)
      );

      id = newRef.key;
      setChatId(id);
    }

    await set(
      ref(database, `mekdellaAI/${user.uid}/chats/${id}`),
      {
        title: (
          finalMessages.find(m => m.role === "user")?.text ||
          "New Chat"
        ).slice(0, 60),
        messages: finalMessages,
        tool,
        updatedAt: Date.now()
      }
    );
  };

  // Send message
  const sendMessage = async () => {
    const q = message.trim();

    if ((!q && !image && !document) || thinking) return;

    const question = q ||
      "ይህን ፎቶ ወይም ፋይል ተመልከትና አብራራልኝ።";

    const userMsg = {
      role: "user",
      text: question,
      time: Date.now(),
      imageUri: image?.uri || null,
      fileName: document?.name || null
    };

    const updated = [...messages, userMsg];

    setMessages(updated);
    setMessage("");
    setThinking(true);

    const selectedImageCopy = image;
    const selectedDocumentCopy = document;

    setImage(null);
    setDocument(null);

    try {
      let answer;

      if (selectedDocumentCopy) {
        answer = await analyzeDocument(
          selectedDocumentCopy, question
        );
      } else {
        answer = await askAI(
          question, messages, selectedImageCopy
        );
      }

      const assistantMsg = {
        role: "assistant",
        text: answer || "ምላሽ አልተገኘም።",
        time: Date.now()
      };

      const finalMessages = [...updated, assistantMsg];

      setMessages(finalMessages);
      await saveConversation(finalMessages);

    } catch (e) {
      Alert.alert("AI ስህተት", e.message);
      setMessages(messages);
    } finally {
      setThinking(false);
    }
  };

  // Text to speech
  const speak = async text => {
    if (!text) return;

    try {
      await Speech.stop();
      setSpeaking(true);

      Speech.speak(text, {
        language: selectedVoice?.language || "am-ET",
        ...(selectedVoice?.identifier
          ? { voice: selectedVoice.identifier }
          : {}),
        rate: 0.82,
        pitch: 1.0,
        volume: 1,
        onDone: () => setSpeaking(false),
        onStopped: () => setSpeaking(false),
        onError: error => {
          setSpeaking(false);
          console.log("Speech error:", error);
        }
      });
    } catch (e) {
      setSpeaking(false);
      Alert.alert("የድምጽ ስህተት", e.message);
    }
  };

  const stopSpeaking = async () => {
    await Speech.stop();
    setSpeaking(false);
  };

  // Voice selection
  const chooseVoice = () => {
    if (!amharicVoices.length) {
      Alert.alert(
        "የአማርኛ ድምጽ",
        "በስልክህ ላይ የአማርኛ TTS ድምጽ አልተገኘም። በSettings > General management > Text-to-speech ውስጥ የድምጽ ቋንቋዎችን ፈትሽ።"
      );
      return;
    }

    Alert.alert(
      "የድምጽ ምርጫ",
      "የሚገኙ የአማርኛ ድምጾችን ምረጥ።",
      [
        ...amharicVoices.slice(0, 5).map(v => ({
          text: v.name || v.identifier,
          onPress: () => setSelectedVoice(v)
        })),
        { text: "Cancel", style: "cancel" }
      ]
    );
  };

  // Delete chat
  const deleteChat = id => {
    Alert.alert(
      "ውይይት ማጥፋት",
      "ይህን ውይይት ማጥፋት ይፈልጋሉ?",
      [
        { text: "ተወው", style: "cancel" },
        {
          text: "አጥፋ",
          style: "destructive",
          onPress: async () => {
            try {
              await remove(
                ref(database, `mekdellaAI/${user.uid}/chats/${id}`)
              );

              if (chatId === id) newChat();
            } catch (e) {
              Alert.alert("ስህተት", e.message);
            }
          }
        }
      ]
    );
  };

  // Save note
  const saveNote = async () => {
    if (!note.trim()) return;

    try {
      const n = push(
        ref(database, `mekdellaAI/${user.uid}/notes`)
      );

      await set(n, {
        text: note.trim(),
        createdAt: Date.now()
      });

      setNote("");
      Alert.alert("ተሳክቷል", "ማስታወሻህ ተቀምጧል።");
    } catch (e) {
      Alert.alert("ስህተት", e.message);
    }
  };

  // Delete note
  const deleteNote = async id => {
    try {
      await remove(
        ref(database, `mekdellaAI/${user.uid}/notes/${id}`)
      );
    } catch (e) {
      Alert.alert("ስህተት", e.message);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={BLUE} />
        <Text>MEKDELA AI በመክፈት ላይ...</Text>
      </View>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.login}>
          <Text style={styles.logo}>MEKDELA AI</Text>
          <Text style={styles.subtitle}>
            ብልህ የግል ረዳትህ
          </Text>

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
              {register ? "መለያ ፍጠር" : "ግባ"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setRegister(!register)}>
            <Text style={styles.link}>
              {register ? "ወደ መግቢያ ተመለስ" : "አዲስ መለያ ፍጠር"}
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
          <Text style={styles.headerAction}>ውጣ</Text>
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
            style={[
              styles.tab,
              screen === id && styles.activeTab
            ]}
          >
            <Text style={[
              styles.tabText,
              screen === id && styles.activeTabText
            ]}>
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
                <Text style={styles.subtitle}>
                  ምን ልርዳህ?
                </Text>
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
                  {m.role === "user" ? "አንተ" : "MEKDELLA AI"}
                </Text>

                {m.imageUri && (
                  <Image
                    source={{ uri: m.imageUri }}
                    style={styles.chatImage}
                  />
                )}

                {m.fileName && (
                  <Text style={styles.smallText}>
                    📄 {m.fileName}
                  </Text>
                )}

                <Text style={styles.messageText}>{m.text}</Text>

                {m.role === "assistant" && (
                  <TouchableOpacity onPress={() => speak(m.text)}>
                    <Text style={styles.link}>🔊 በድምጽ አዳምጥ</Text>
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
              <Image
                source={{ uri: image.uri }}
                style={styles.preview}
              />
              <TouchableOpacity onPress={() => setImage(null)}>
                <Text style={{ color: "red" }}>አስወግድ</Text>
              </TouchableOpacity>
            </View>
          )}

          {document && (
            <View style={styles.attachment}>
              <Text style={styles.smallText}>
                📄 {document.name}
              </Text>
              <TouchableOpacity onPress={() => setDocument(null)}>
                <Text style={{ color: "red" }}>አስወግድ</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.attachButton} onPress={pickImage}>
              <Text style={styles.actionText}>🖼 Photo</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.attachButton} onPress={takePhoto}>
              <Text style={styles.actionText}>📷 Camera</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.attachButton} onPress={pickDocument}>
              <Text style={styles.actionText}>📄 File</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.inputArea}>
            <TextInput
              style={styles.chatInput}
              placeholder="MEKDELA AIን ጠይቀው..."
              value={message}
              onChangeText={setMessage}
              multiline
            />

            <TouchableOpacity
              style={styles.sendButton}
              onPress={sendMessage}
              disabled={thinking}
            >
              <Text style={styles.buttonText}>ላክ</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.voiceRow}>
            <TouchableOpacity onPress={chooseVoice}>
              <Text style={styles.link}>የድምጽ ምርጫ</Text>
            </TouchableOpacity>

            {speaking && (
              <TouchableOpacity onPress={stopSpeaking}>
                <Text style={{ color: "red", fontWeight: "bold" }}>
                  ■ ድምጽ አቁም
                </Text>
              </TouchableOpacity>
            )}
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
            placeholder="ማስታወሻህን ጻፍ..."
            value={note}
            onChangeText={setNote}
            multiline
          />

          <TouchableOpacity style={styles.button} onPress={saveNote}>
            <Text style={styles.buttonText}>አስቀምጥ</Text>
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
  container: { flex: 1, backgroundColor: "#F2F6FC" },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  login: { flex: 1, justifyContent: "center", padding: 25 },
  logo: { fontSize: 30, fontWeight: "bold", color: BLUE, textAlign: "center" },
  subtitle: { fontSize: 17, color: "#718096", textAlign: "center", marginVertical: 15 },
  input: { backgroundColor: "white", padding: 15, borderRadius: 12, marginVertical: 8, borderWidth: 1, borderColor: "#DCE5F0" },
  button: { backgroundColor: BLUE, padding: 15, borderRadius: 12, alignItems: "center", marginVertical: 10 },
  buttonText: { color: "white", fontWeight: "bold" },
  link: { color: BLUE, textAlign: "center", padding: 8, fontWeight: "bold" },
  header: { backgroundColor: BLUE, padding: 18, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  headerTitle: { color: "white", fontSize: 21, fontWeight: "bold" },
  headerAction: { color: "white" },
  tabs: { flexDirection: "row", backgroundColor: "white", justifyContent: "space-around" },
  tab: { padding: 13 },
  activeTab: { borderBottomWidth: 3, borderBottomColor: BLUE },
  tabText: { color: "#718096" },
  activeTabText: { color: BLUE, fontWeight: "bold" },
  toolBar: { flexDirection: "row", justifyContent: "space-between", padding: 12 },
  smallText: { color: "#718096" },
  chatArea: { flex: 1, padding: 12 },
  welcome: { paddingVertical: 70 },
  message: { padding: 13, borderRadius: 13, marginVertical: 6, maxWidth: "90%" },
  userMessage: { alignSelf: "flex-end", backgroundColor: "#DCEBFA" },
  aiMessage: { alignSelf: "flex-start", backgroundColor: "white" },
  messageRole: { color: BLUE, fontWeight: "bold", marginBottom: 6 },
  messageText: { color: "#172B4D", fontSize: 15, lineHeight: 23 },
  inputArea: { flexDirection: "row", padding: 10, backgroundColor: "white", alignItems: "center" },
  chatInput: { flex: 1, backgroundColor: "#F2F6FC", borderRadius: 12, padding: 12, maxHeight: 110 },
  sendButton: { backgroundColor: BLUE, padding: 15, borderRadius: 10, marginLeft: 7 },
  page: { flex: 1, padding: 15 },
  sectionTitle: { fontSize: 21, fontWeight: "bold", color: BLUE, marginBottom: 15 },
  listItem: { backgroundColor: "white", padding: 15, borderRadius: 12, marginVertical: 5 },
  listText: { color: "#172B4D", fontSize: 15 },
  historyItem: { backgroundColor: "white", padding: 15, borderRadius: 12, marginVertical: 5, flexDirection: "row", alignItems: "center" },
  actionRow: { flexDirection: "row", justifyContent: "space-around", backgroundColor: "white", paddingVertical: 8 },
  attachButton: { backgroundColor: "#E5EFFA", padding: 9, borderRadius: 9 },
  actionText: { color: BLUE, fontWeight: "bold", fontSize: 12 },
  attachment: { backgroundColor: "white", padding: 8, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  preview: { width: 65, height: 65, borderRadius: 8 },
  chatImage: { width: 190, height: 190, borderRadius: 10, marginVertical: 7 },
  voiceRow: { flexDirection: "row", justifyContent: "space-around", backgroundColor: "white", padding: 5 }
});
