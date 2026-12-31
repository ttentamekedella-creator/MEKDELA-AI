import React, { useState, useEffect, useRef } from "react";
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  Alert,
  StyleSheet,
  Share
} from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Speech from "expo-speech";

import {
  account,
  databases,
  DATABASE_ID,
  CHAT_COLLECTION_ID,
  ID,
  Query,
  Permission,
  Role
} from "./appwrite";

// =====================================
// GEMINI SETTINGS
// =====================================

const GEMINI_API_KEY = "PASTE_YOUR_GEMINI_API_KEY_HERE";
const GEMINI_MODEL = "gemini-3.8-flash";

const APP_NAME = "መቅደላ AI";

// =====================================
// MODES
// =====================================

const MODES = [
  { name: "ሁሉም", icon: "🤖" },
  { name: "ጤና", icon: "🩺" },
  { name: "ትምህርት", icon: "📚" },
  { name: "ንግድ", icon: "💼" },
  { name: "ኮድ", icon: "💻" },
  { name: "ትርጉም", icon: "🌐" },
  { name: "ምርምር", icon: "🔍" },
  { name: "ፈጠራ", icon: "🎨" },
  { name: "ግብርና", icon: "🌾" },
  { name: "ሳይንስ", icon: "🔬" }
];

// =====================================
// WELCOME MESSAGE
// =====================================

const WELCOME = {
  role: "assistant",
  text:
    "ሰላም! 👋\n" +
    "እኔ መቅደላ AI ነኝ።\n" +
    "የሰራኝም ታከለ ዋጋው ነው።\n" +
    "የደከመህ ይመስላል፤ ምን ላግዝህ?\n\n" +
    "ጥያቄህን ጻፍልኝ። ለመርዳት ዝግጁ ነኝ! ❤️"
};

// =====================================
// MAIN APP
// =====================================

export default function App() {
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState("ሁሉም");
  const [loading, setLoading] = useState(false);
  const [dark, setDark] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [userId, setUserId] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  const scrollRef = useRef(null);

  const colors = dark
    ? {
        bg: "#101827",
        card: "#1E293B",
        text: "#FFFFFF",
        input: "#263449",
        border: "#34445B"
      }
    : {
        bg: "#F5F8FC",
        card: "#FFFFFF",
        text: "#17212B",
        input: "#F0F4F8",
        border: "#DCE5F0"
      };

  // =====================================
  // APPWRITE LOGIN
  // =====================================

  useEffect(() => {
    let mounted = true;

    async function initializeAppwrite() {
      try {
        let user;

        try {
          user = await account.get();
        } catch (error) {
          await account.createAnonymousSession();
          user = await account.get();
        }

        if (!mounted) return;

        setUserId(user.$id);

        await loadHistory(user.$id);

      } catch (error) {
        console.log("Appwrite login error:", error);

        Alert.alert(
          "የግንኙነት ስህተት",
          "Appwrite ጋር መገናኘት አልተቻለም።"
        );

      } finally {
        if (mounted) {
          setAuthReady(true);
        }
      }
    }

    initializeAppwrite();

    return () => {
      mounted = false;
      Speech.stop();
    };
  }, []);

  // =====================================
  // LOCAL STORAGE
  // =====================================

  function localKey(uid) {
    return "mekdela_history_" + uid;
  }

  async function saveLocalHistory(data, uid = userId) {
    try {
      if (!uid) return;

      await AsyncStorage.setItem(
        localKey(uid),
        JSON.stringify(data)
      );
    } catch (error) {
      console.log("Local save error:", error);
    }
  }

  // =====================================
  // SAVE ONE MESSAGE TO APPWRITE
  // =====================================

  async function saveCloudMessage(item, uid = userId) {
    if (!uid) {
      throw new Error("User ID አልተገኘም።");
    }

    await databases.createDocument(
      DATABASE_ID,
      CHAT_COLLECTION_ID,
      ID.unique(),
      {
        userId: uid,
        message: item.text,
        role: item.role,
        createdAt: new Date().toISOString()
      },
      [
        Permission.read(Role.user(uid)),
        Permission.update(Role.user(uid)),
        Permission.delete(Role.user(uid))
      ]
    );
  }

  // =====================================
  // LOAD CHAT HISTORY
  // =====================================

  async function loadHistory(uid) {
    try {
      const result = await databases.listDocuments(
        DATABASE_ID,
        CHAT_COLLECTION_ID,
        [
          Query.equal("userId", uid),
          Query.orderAsc("createdAt"),
          Query.limit(100)
        ]
      );

      if (
        result.documents &&
        result.documents.length > 0
      ) {
        const cloudMessages = result.documents.map(doc => ({
          role: doc.role,
          text: doc.message
        }));

        const loadedMessages = [
          WELCOME,
          ...cloudMessages
        ];

        setMessages(loadedMessages);

        await saveLocalHistory(loadedMessages, uid);

      } else {
        const saved = await AsyncStorage.getItem(
          localKey(uid)
        );

        if (saved) {
          const parsed = JSON.parse(saved);

          if (Array.isArray(parsed)) {
            setMessages(parsed);
          } else {
            setMessages([WELCOME]);
          }
        } else {
          setMessages([WELCOME]);
        }
      }

    } catch (error) {
      console.log("Load history error:", error);

      try {
        const saved = await AsyncStorage.getItem(
          localKey(uid)
        );

        if (saved) {
          const parsed = JSON.parse(saved);

          if (Array.isArray(parsed)) {
            setMessages(parsed);
          }
        }
      } catch (localError) {
        console.log("Local history error:", localError);
      }
    }
  }

  // =====================================
  // SAVE MESSAGE LOCALLY AND IN CLOUD
  // =====================================

  async function persistMessage(item, updatedMessages) {
    await saveLocalHistory(updatedMessages, userId);

    try {
      await saveCloudMessage(item, userId);
      return true;

    } catch (error) {
      console.log("Appwrite save error:", error);

      Alert.alert(
        "ማስቀመጥ አልተሳካም",
        "መልዕክቱ በስልክህ ተቀምጧል። Appwrite Collection Permissions አረጋግጥ።"
      );

      return false;
    }
  }

  // =====================================
  // VOICE
  // =====================================

  function speak(text) {
    if (!voiceEnabled || !text) return;

    Speech.stop();

    Speech.speak(text, {
      language: "am-ET",
      rate: 0.88,
      pitch: 1.0
    });
  }

  // =====================================
  // GEMINI AI DIRECT CONNECTION
  // =====================================

  async function askGemini(question, history) {
    if (
      !GEMINI_API_KEY ||
      GEMINI_API_KEY === "PASTE_YOUR_GEMINI_API_KEY_HERE"
    ) {
      throw new Error(
        "Gemini API Key አልተገባም።"
      );
    }

    const contents = history
      .filter(item =>
        item.role === "user" ||
        item.role === "assistant"
      )
      .slice(-12)
      .map(item => ({
        role:
          item.role === "assistant"
            ? "model"
            : "user",
        parts: [
          {
            text: item.text
          }
        ]
      }));

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": GEMINI_API_KEY
        },

        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text:
                  "አንተ መቅደላ AI ነህ። " +
                  "በታከለ ዋጋው የተሰራህ ነህ። " +
                  "በአማርኛና በእንግሊዝኛ በግልጽ፣ " +
                  "በትክክልና በአክብሮት መልስ። " +
                  "የተመረጠው ሁኔታ: " + mode
              }
            ]
          },

          contents: contents,

          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 4096
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error?.message ||
        "Gemini API ስህተት ተፈጥሯል።"
      );
    }

    const reply = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      throw new Error(
        "Gemini ምላሽ አልሰጠም።"
      );
    }

    return reply;
  }

  // =====================================
  // SEND MESSAGE
  // =====================================

  async function sendMessage() {
    if (!input.trim() || loading) return;

    if (!userId) {
      Alert.alert(
        "ትንሽ ጠብቅ",
        "Appwrite እየተገናኘ ነው።"
      );
      return;
    }

    const question = input.trim();

    const userMessage = {
      role: "user",
      text: question
    };

    const next = [
      ...messages,
      userMessage
    ];

    setInput("");
    setMessages(next);

    await persistMessage(userMessage, next);

    setLoading(true);

    try {
      const reply = await askGemini(
        question,
        next.slice(1)
      );

      const assistantMessage = {
        role: "assistant",
        text: reply
      };

      const updated = [
        ...next,
        assistantMessage
      ];

      setMessages(updated);

      await persistMessage(
        assistantMessage,
        updated
      );

      speak(reply);

    } catch (error) {
      console.log("Gemini error:", error);

      const assistantMessage = {
        role: "assistant",
        text:
          "⚠️ " +
          (error.message || "ያልታወቀ ስህተት")
      };

      const updated = [
        ...next,
        assistantMessage
      ];

      setMessages(updated);

      await persistMessage(
        assistantMessage,
        updated
      );

    } finally {
      setLoading(false);
    }
  }

  // =====================================
  // DELETE CLOUD HISTORY
  // =====================================

  async function deleteAllCloudMessages(uid) {
    if (!uid) return;

    while (true) {
      const result = await databases.listDocuments(
        DATABASE_ID,
        CHAT_COLLECTION_ID,
        [
          Query.equal("userId", uid),
          Query.limit(100)
        ]
      );

      if (
        !result.documents ||
        result.documents.length === 0
      ) {
        break;
      }

      for (const doc of result.documents) {
        await databases.deleteDocument(
          DATABASE_ID,
          CHAT_COLLECTION_ID,
          doc.$id
        );
      }
    }
  }

  // =====================================
  // CLEAR CHAT
  // =====================================

  function clearChat() {
    Alert.alert(
      "ታሪክ አጥፋ",
      "የቻት ታሪኩን ማጥፋት ትፈልጋለህ?",

      [
        {
          text: "አይ",
          style: "cancel"
        },

        {
          text: "አዎ",
          style: "destructive",

          onPress: async () => {
            Speech.stop();

            setMessages([WELCOME]);

            try {
              await AsyncStorage.removeItem(
                "mekdela_history"
              );

              await AsyncStorage.removeItem(
                localKey(userId)
              );

              await deleteAllCloudMessages(userId);

              Alert.alert(
                "ተሳክቷል",
                "የቻት ታሪኩ ተሰርዟል።"
              );

            } catch (error) {
              console.log("Clear history error:", error);

              Alert.alert(
                "ስህተት",
                "ታሪኩን ማጥፋት አልተቻለም።"
              );
            }
          }
        }
      ]
    );
  }

  // =====================================
  // SHARE MESSAGE
  // =====================================

  async function shareMessage(text) {
    try {
      await Share.share({
        message: text
      });
    } catch (error) {
      Alert.alert(
        "ስህተት",
        "ማጋራት አልተቻለም።"
      );
    }
  }

  function stopVoice() {
    Speech.stop();
  }

  // =====================================
  // NEW CHAT
  // =====================================

  function newChat() {
    Alert.alert(
      "አዲስ ውይይት",
      "አዲስ ውይይት መጀመር ትፈልጋለህ?",

      [
        {
          text: "ተወው",
          style: "cancel"
        },

        {
          text: "ጀምር",

          onPress: async () => {
            const fresh = [WELCOME];

            setMessages(fresh);

            Speech.stop();

            await saveLocalHistory(
              fresh,
              userId
            );
          }
        }
      ]
    );
  }

  // =====================================
  // APP UI
  // =====================================

  return (
    <SafeAreaView
      style={[
        styles.container,
        { backgroundColor: colors.bg }
      ]}
    >
      <StatusBar
        backgroundColor="#0756A8"
        barStyle="light-content"
      />

      <View style={styles.header}>
        <View>
          <Text style={styles.logo}>
            ✦ መቅደላ AI
          </Text>

          <Text style={styles.subtitle}>
            MEKDELA AI PRO • SMART ASSISTANT
          </Text>
        </View>

        <TouchableOpacity
          onPress={() => setDark(!dark)}
        >
          <Text style={styles.headerButton}>
            {dark ? "☀️" : "🌙"}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.toolbar}>
        <TouchableOpacity
          onPress={newChat}
          style={styles.toolButton}
        >
          <Text style={styles.toolText}>
            ＋ አዲስ
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setVoiceEnabled(!voiceEnabled)}
          style={styles.toolButton}
        >
          <Text style={styles.toolText}>
            {voiceEnabled ? "🔊 ድምፅ ON" : "🔇 ድምፅ OFF"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={stopVoice}
          style={styles.toolButton}
        >
          <Text style={styles.toolText}>
            ⏹ አቁም
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={clearChat}
          style={styles.toolButton}
        >
          <Text style={styles.toolText}>
            🗑
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.modeBox}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
        >
          {MODES.map(item => (
            <TouchableOpacity
              key={item.name}
              onPress={() => setMode(item.name)}
              style={[
                styles.mode,
                mode === item.name && styles.activeMode
              ]}
            >
              <Text style={styles.modeText}>
                {item.icon} {item.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={
          Platform.OS === "ios"
            ? "padding"
            : undefined
        }
      >
        <ScrollView
          ref={scrollRef}
          style={styles.chat}
          contentContainerStyle={{
            paddingBottom: 15
          }}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() =>
            scrollRef.current?.scrollToEnd({
              animated: true
            })
          }
        >
          {!authReady && (
            <Text style={styles.loading}>
              🔄 Appwrite እየተገናኘ ነው...
            </Text>
          )}

          {messages.map((item, index) => (
            <View
              key={index}
              style={[
                styles.message,

                item.role === "user"
                  ? styles.user
                  : [
                      styles.assistant,
                      {
                        backgroundColor: colors.card
                      }
                    ]
              ]}
            >
              <Text
                style={[
                  item.role === "user"
                    ? styles.userText
                    : styles.assistantText,

                  item.role !== "user" && {
                    color: colors.text
                  }
                ]}
              >
                {item.text}
              </Text>

              {item.role === "assistant" && (
                <View style={styles.messageActions}>
                  <TouchableOpacity
                    onPress={() => speak(item.text)}
                  >
                    <Text style={styles.actionText}>
                      🔊 አዳምጥ
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => shareMessage(item.text)}
                  >
                    <Text style={styles.actionText}>
                      📤 አጋራ
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ))}

          {loading && (
            <Text style={styles.loading}>
              ✨ መቅደላ AI እያሰበ ነው...
            </Text>
          )}
        </ScrollView>

        <View
          style={[
            styles.inputBox,
            {
              backgroundColor: colors.card
            }
          ]}
        >
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: colors.input,
                color: colors.text
              }
            ]}
            placeholder="ጥያቄህን እዚህ ጻፍ..."
            placeholderTextColor="#888"
            value={input}
            onChangeText={setInput}
            multiline
          />

          <TouchableOpacity
            style={[
              styles.send,
              !authReady && { opacity: 0.5 }
            ]}
            onPress={sendMessage}
            disabled={
              loading ||
              !authReady ||
              !userId
            }
          >
            <Text style={styles.sendText}>
              ➤
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <Text style={styles.footer}>
        MEKDELA AI • በታከለ ዋጋው የተሰራ
      </Text>
    </SafeAreaView>
  );
}

// =====================================
// STYLES - ORIGINAL DESIGN
// =====================================

const styles = StyleSheet.create({
  container: {
    flex: 1
  },

  header: {
    backgroundColor: "#0756A8",
    padding: 18,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },

  logo: {
    color: "white",
    fontSize: 27,
    fontWeight: "bold"
  },

  subtitle: {
    color: "#DCEBFF",
    fontSize: 11,
    marginTop: 4
  },

  headerButton: {
    fontSize: 25
  },

  toolbar: {
    backgroundColor: "#0756A8",
    flexDirection: "row",
    justifyContent: "space-around",
    paddingBottom: 12
  },

  toolButton: {
    backgroundColor: "#176BB9",
    borderRadius: 12,
    padding: 8
  },

  toolText: {
    color: "white",
    fontSize: 11,
    fontWeight: "bold"
  },

  modeBox: {
    backgroundColor: "white",
    padding: 10
  },

  mode: {
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: "#E8F0FA",
    marginRight: 8
  },

  activeMode: {
    backgroundColor: "#B9D9FF"
  },

  modeText: {
    color: "#0756A8",
    fontWeight: "bold"
  },

  chat: {
    flex: 1,
    padding: 12
  },

  message: {
    padding: 14,
    borderRadius: 18,
    marginBottom: 12,
    maxWidth: "92%"
  },

  user: {
    backgroundColor: "#0756A8",
    alignSelf: "flex-end"
  },

  assistant: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: "#DCE5F0"
  },

  userText: {
    color: "white",
    fontSize: 16,
    lineHeight: 25
  },

  assistantText: {
    fontSize: 16,
    lineHeight: 25
  },

  messageActions: {
    flexDirection: "row",
    marginTop: 12,
    gap: 20
  },

  actionText: {
    color: "#0756A8",
    fontSize: 12,
    fontWeight: "bold"
  },

  loading: {
    color: "#0756A8",
    padding: 10,
    fontWeight: "bold"
  },

  inputBox: {
    flexDirection: "row",
    padding: 10,
    alignItems: "center"
  },

  input: {
    flex: 1,
    borderRadius: 20,
    padding: 12,
    maxHeight: 120,
    fontSize: 15
  },

  send: {
    backgroundColor: "#0756A8",
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8
  },

  sendText: {
    color: "white",
    fontSize: 24
  },

  footer: {
    textAlign: "center",
    color: "#0756A8",
    backgroundColor: "white",
    fontSize: 10,
    padding: 7
  }
});
