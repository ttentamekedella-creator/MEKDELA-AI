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
  StyleSheet
} from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";

const APP_NAME = "መቅደላ AI";
const BACKEND_URL = "";

const MODES = [
  { name: "ሁሉም", icon: "🤖" },
  { name: "ጤና", icon: "🩺" },
  { name: "ትምህርት", icon: "📚" },
  { name: "ንግድ", icon: "💼" },
  { name: "ኮድ", icon: "💻" },
  { name: "ትርጉም", icon: "🌐" }
];

const WELCOME = {
  role: "assistant",
  text: "ሰላም! 👋\nእኔ መቅደላ AI ነኝ።\nጥያቄህን በአማርኛ ወይም በእንግሊዝኛ ጻፍልኝ።"
};

export default function App() {
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState("ሁሉም");
  const [loading, setLoading] = useState(false);

  const scrollRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    loadHistory();

    return () => {
      mountedRef.current = false;
    };
  }, []);

  async function loadHistory() {
    try {
      const saved = await AsyncStorage.getItem("mekdela_history");

      if (saved) {
        const parsed = JSON.parse(saved);

        if (Array.isArray(parsed)) {
          setMessages(parsed);
        }
      }
    } catch (error) {
      console.log("History loading error:", error);
    }
  }

  async function saveHistory(data) {
    try {
      await AsyncStorage.setItem(
        "mekdela_history",
        JSON.stringify(data)
      );
    } catch (error) {
      console.log("History saving error:", error);
    }
  }

  async function sendMessage() {
    if (!input.trim() || loading) return;

    const question = input.trim();

    const next = [
      ...messages,
      { role: "user", text: question }
    ];

    setInput("");
    setMessages(next);
    await saveHistory(next);
    setLoading(true);

    try {
      if (!BACKEND_URL.trim()) {
        throw new Error(
          "AI አገናኝ ገና አልተዘጋጀም።"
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
          history: next.slice(-10)
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "AI ስህተት ተፈጥሯል።"
        );
      }

      if (typeof data.reply !== "string") {
        throw new Error("AI ትክክለኛ ምላሽ አልሰጠም።");
      }

      const updated = [
        ...next,
        {
          role: "assistant",
          text: data.reply
        }
      ];

      setMessages(updated);
      await saveHistory(updated);

    } catch (error) {
      const updated = [
        ...next,
        {
          role: "assistant",
          text: "⚠️ " + (error.message || "ያልታወቀ ስህተት")
        }
      ];

      setMessages(updated);
      await saveHistory(updated);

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
            setMessages([WELCOME]);

            try {
              await AsyncStorage.removeItem("mekdela_history");
            } catch (error) {
              console.log(error);
            }
          }
        }
      ]
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        backgroundColor="#0756A8"
        barStyle="light-content"
      />

      <View style={styles.header}>
        <View>
          <Text style={styles.logo}>✦ መቅደላ AI</Text>
          <Text style={styles.subtitle}>
            MEKDELA AI • ብልህ የዲጂታል ረዳት
          </Text>
        </View>

        <TouchableOpacity onPress={clearChat}>
          <Text style={styles.clear}>🗑</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.modeBox}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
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
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() =>
            scrollRef.current?.scrollToEnd({ animated: true })
          }
        >
          {messages.map((item, index) => (
            <View
              key={index}
              style={[
                styles.message,
                item.role === "user"
                  ? styles.user
                  : styles.assistant
              ]}
            >
              <Text
                style={
                  item.role === "user"
                    ? styles.userText
                    : styles.assistantText
                }
              >
                {item.text}
              </Text>
            </View>
          ))}

          {loading && (
            <Text style={styles.loading}>
              መቅደላ AI እያሰበ ነው...
            </Text>
          )}
        </ScrollView>

        <View style={styles.inputBox}>
          <TextInput
            style={styles.input}
            placeholder="ጥያቄህን እዚህ ጻፍ..."
            placeholderTextColor="#888"
            value={input}
            onChangeText={setInput}
            multiline
          />

          <TouchableOpacity
            style={styles.send}
            onPress={sendMessage}
            disabled={loading}
          >
            <Text style={styles.sendText}>➤</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <Text style={styles.footer}>
        MEKDELA AI • እውቀት በእጅህ
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F8FC"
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
    fontSize: 12,
    marginTop: 4
  },

  clear: {
    fontSize: 24
  },

  modeBox: {
    backgroundColor: "white",
    padding: 10
  },

  mode: {
    paddingHorizontal: 16,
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
    maxWidth: "90%"
  },

  user: {
    backgroundColor: "#0756A8",
    alignSelf: "flex-end"
  },

  assistant: {
    backgroundColor: "white",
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
    color: "#17212B",
    fontSize: 16,
    lineHeight: 25
  },

  loading: {
    color: "#0756A8",
    padding: 10
  },

  inputBox: {
    flexDirection: "row",
    backgroundColor: "white",
    padding: 10,
    alignItems: "center"
  },

  input: {
    flex: 1,
    backgroundColor: "#F0F4F8",
    borderRadius: 20,
    padding: 12,
    maxHeight: 120,
    color: "#111"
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
    padding: 5
  }
});
