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
  onAuthStateChanged,
  signInAnonymously
} from "firebase/auth";

import {
  ref,
  get,
  set,
  remove
} from "firebase/database";

import { auth, database } from "./firebase";

const APP_NAME = "መቅደላ AI";
const BACKEND_URL = "";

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

const WELCOME = {
  role: "assistant",
  text:
    "ሰላም! 👋\n" +
    "እኔ መቅደላ AI ነኝ።\n" +
    "የሰራኝም ታከለ ዋጋው ነው።\n" +
    "የደከመህ ይመስላል፤ ምን ላግዝህ?\n\n" +
    "ጥያቄህን ጻፍልኝ። ለመርዳት ዝግጁ ነኝ! ❤️"
};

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

  // Firebase Authentication
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async user => {
      try {
        if (user) {
          setUserId(user.uid);
          await loadHistory(user.uid);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.log("Authentication error:", error);
        Alert.alert(
          "የግንኙነት ስህተት",
          "Firebase ጋር መገናኘት አልተቻለም።"
        );
      } finally {
        setAuthReady(true);
      }
    });

    return () => {
      unsubscribe();
      Speech.stop();
    };
  }, []);

  // Load chat history from local storage and Firebase
  async function loadHistory(uid) {
    try {
      const local = await AsyncStorage.getItem("mekdela_history");

      if (local) {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed)) {
          setMessages(parsed);
        }
      }

      const snapshot = await get(
        ref(database, `users/${uid}/history`)
      );

      if (snapshot.exists()) {
        const cloudMessages = snapshot.val();

        if (Array.isArray(cloudMessages)) {
          setMessages(cloudMessages);

          await AsyncStorage.setItem(
            "mekdela_history",
            JSON.stringify(cloudMessages)
          );
        }
      }
    } catch (error) {
      console.log("Load history error:", error);
    }
  }

  // Save chat history locally and in Firebase
  async function saveHistory(data, uid = userId) {
    try {
      await AsyncStorage.setItem(
        "mekdela_history",
        JSON.stringify(data)
      );

      if (uid) {
        await set(
          ref(database, `users/${uid}/history`),
          data
        );
      }
    } catch (error) {
      console.log("Save history error:", error);
      Alert.alert(
        "ማስቀመጥ አልተሳካም",
        "የFirebase ግንኙነትን አረጋግጥ።"
      );
    }
  }

  function speak(text) {
    if (!voiceEnabled || !text) return;

    Speech.stop();

    Speech.speak(text, {
      language: "am-ET",
      rate: 0.88,
      pitch: 1.0
    });
  }

  async function sendMessage() {
    if (!input.trim() || loading) return;

    if (!userId) {
      Alert.alert(
        "ትንሽ ጠብቅ",
        "Firebase እየተገናኘ ነው።"
      );
      return;
    }

    const question = input.trim();

    const next = [
      ...messages,
      { role: "user", text: question }
    ];

    setInput("");
    setMessages(next);
    await saveHistory(next, userId);
    setLoading(true);

    try {
      if (!BACKEND_URL.trim()) {
        throw new Error(
          "AI Backend አልተገናኘም። Backend URL ማስገባት ያስፈልጋል።"
        );
      }

      const response = await fetch(BACKEND_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: question,
          mode: mode,
          history: next.slice(-12)
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "AI ስህተት ተፈጥሯል።"
        );
      }

      if (typeof data.reply !== "string") {
        throw new Error("ትክክለኛ ምላሽ አልተገኘም።");
      }

      const updated = [
        ...next,
        { role: "assistant", text: data.reply }
      ];

      setMessages(updated);
      await saveHistory(updated, userId);
      speak(data.reply);

    } catch (error) {
      const updated = [
        ...next,
        {
          role: "assistant",
          text: "⚠️ " + (error.message || "ያልታወቀ ስህተት")
        }
      ];

      setMessages(updated);
      await saveHistory(updated, userId);

    } finally {
      setLoading(false);
    }
  }

  function clearChat() {
    Alert.alert(
      "ታሪክ አጥፋ",
      "የቻት ታሪኩን ማጥፋት ትፈልጋለህ?",
      [
        { text: "አይ", style: "cancel" },
        {
          text: "አዎ",
          style: "destructive",
          onPress: async () => {
            Speech.stop();
            setMessages([WELCOME]);

            try {
              await AsyncStorage.removeItem("mekdela_history");

              if (userId) {
                await remove(
                  ref(database, `users/${userId}/history`)
                );
              }
            } catch (error) {
              console.log("Clear history error:", error);
            }
          }
        }
      ]
    );
  }

  async function shareMessage(text) {
    try {
      await Share.share({ message: text });
    } catch (error) {
      Alert.alert("ስህተት", "ማጋራት አልተቻለም።");
    }
  }

  function stopVoice() {
    Speech.stop();
  }

  function newChat() {
    Alert.alert(
      "አዲስ ውይይት",
      "አዲስ ውይይት መጀመር ትፈልጋለህ?",
      [
        { text: "ተወው", style: "cancel" },
        {
          text: "ጀምር",
          onPress: async () => {
            const fresh = [WELCOME];

            setMessages(fresh);
            Speech.stop();
            await saveHistory(fresh, userId);
          }
        }
      ]
    );
  }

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
          <Text style={styles.logo}>✦ መቅደላ AI</Text>
          <Text style={styles.subtitle}>
            MEKDELA AI PRO • SMART ASSISTANT
          </Text>
        </View>

        <TouchableOpacity onPress={() => setDark(!dark)}>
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
          <Text style={styles.toolText}>＋ አዲስ</Text>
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
          <Text style={styles.toolText}>⏹ አቁም</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={clearChat}
          style={styles.toolButton}
        >
          <Text style={styles.toolText}>🗑</Text>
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
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.chat}
          contentContainerStyle={{ paddingBottom: 15 }}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() =>
            scrollRef.current?.scrollToEnd({ animated: true })
          }
        >
          {!authReady && (
            <Text style={styles.loading}>
              🔄 Firebase እየተገናኘ ነው...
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
                      { backgroundColor: colors.card }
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
            { backgroundColor: colors.card }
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
            disabled={loading || !authReady || !userId}
          >
            <Text style={styles.sendText}>➤</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <Text style={styles.footer}>
        MEKDELA AI • በታከለ ዋጋው የተሰራ
      </Text>
    </SafeAreaView>
  );
}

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
