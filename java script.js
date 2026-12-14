import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  FlatList,
  SafeAreaView,
  Dimensions,
  ActivityIndicator,
  Alert,
  StatusBar,
} from 'react-native';
import { createClient } from '@supabase/supabase-js';

// ==========================================
// 1. SUPABASE AYARLARI (BURAYI DOLDURUN)
// ==========================================
const SUPABASE_URL = 'https://SENIN-PROJE-ID.supabase.co';
const SUPABASE_ANON_KEY = 'SENIN-SUPABASE-ANON-PUBLIC-KEYIN';

// Supabase istemcisini başlat (URL girilmemişse hata vermemesi için kontrol)
const isSupabaseConfigured = SUPABASE_URL.startsWith('https://') && !SUPABASE_URL.includes('SENIN-PROJE-ID');
const supabase = isSupabaseConfigured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

// ==========================================
// 2. OYUN SABİTLERİ VE TASARIM AYARLARI
// ==========================================
const { width } = Dimensions.get('window');
const GRID_SIZE = 15; // 15x15 oyun alanı
const CELL_SIZE = Math.floor((width - 48) / GRID_SIZE);
const INITIAL_SNAKE = [
  { x: 7, y: 7 },
  { x: 7, y: 8 },
  { x: 7, y: 9 },
];
const INITIAL_DIRECTION = { x: 0, y: -1 }; // Yukarı
const GAME_SPEED = 140; // ms (Düşük sayı = daha hızlı yılan)

export default function App() {
  // Oyun Durumları
  const [snake, setSnake] = useState(INITIAL_SNAKE);
  const [food, setFood] = useState({ x: 4, y: 4 });
  const [direction, setDirection] = useState(INITIAL_DIRECTION);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);
  const [score, setScore] = useState(0);

  // Supabase ve Liderlik Tablosu Durumları
  const [playerName, setPlayerName] = useState('');
  const [leaderboard, setLeaderboard] = useState([]);
  const [loadingScores, setLoadingScores] = useState(false);
  const [submittingScore, setSubmittingScore] = useState(false);
  const [scoreSaved, setScoreSaved] = useState(false);

  // Anlık yön değişimlerinde kendi içine çarpmayı önlemek için ref
  const currentDirectionRef = useRef(INITIAL_DIRECTION);

  // Uygulama açıldığında liderlik tablosunu çek
  useEffect(() => {
    fetchLeaderboard();
  }, []);

  // ==========================================
  // 3. SUPABASE FONKSİYONLARI
  // ==========================================
  const fetchLeaderboard = async () => {
    if (!supabase) return;
    setLoadingScores(true);
    try {
      const { data, error } = await supabase
        .from('leaderboard')
        .select('*')
        .order('score', { ascending: false })
        .limit(10);

      if (error) throw error;
      if (data) setLeaderboard(data);
    } catch (error) {
      console.log('Skor çekme hatası:', error.message);
    } finally {
      setLoadingScores(false);
    }
  };

  const saveScoreToSupabase = async () => {
    if (!supabase) {
      Alert.alert('Uyarı', 'Lütfen önce App.js içindeki Supabase URL ve Key bilgilerini girin!');
      return;
    }
    if (!playerName.trim()) {
      Alert.alert('Hata', 'Lütfen adını veya takma adını gir!');
      return;
    }

    setSubmittingScore(true);
    try {
      const { error } = await supabase
        .from('leaderboard')
        .insert([{ player_name: playerName.trim(), score: score }]);

      if (error) throw error;

      setScoreSaved(true);
      fetchLeaderboard(); // Listeyi güncelle
    } catch (error) {
      Alert.alert('Hata', 'Skor kaydedilirken bir sorun oluştu: ' + error.message);
    } finally {
      setSubmittingScore(false);
    }
  };

  // ==========================================
  // 4. OYUN MEKANİĞİ
  // ==========================================
  const generateFood = (currentSnake) => {
    let newFood;
    while (true) {
      newFood = {
        x: Math.floor(Math.random() * GRID_SIZE),
        y: Math.floor(Math.random() * GRID_SIZE),
      };
      // Yem yılanın üzerinde oluşmasın
      const onSnake = currentSnake.some(
        (segment) => segment.x === newFood.x && segment.y === newFood.y
      );
      if (!onSnake) break;
    }
    return newFood;
  };

  const startGame = () => {
    setSnake(INITIAL_SNAKE);
    setDirection(INITIAL_DIRECTION);
    currentDirectionRef.current = INITIAL_DIRECTION;
    setFood(generateFood(INITIAL_SNAKE));
    setScore(0);
    setIsGameOver(false);
    setScoreSaved(false);
    setIsPlaying(true);
  };

  const changeDirection = (newDir) => {
    // Ters yöne ani dönüşü engelle
    if (
      (newDir.x !== 0 && newDir.x === -currentDirectionRef.current.x) ||
      (newDir.y !== 0 && newDir.y === -currentDirectionRef.current.y)
    ) {
      return;
    }
    setDirection(newDir);
  };

  useEffect(() => {
    if (!isPlaying || isGameOver) return;

    const moveSnake = () => {
      setSnake((prevSnake) => {
        const head = prevSnake[0];
        const newHead = {
          x: head.x + direction.x,
          y: head.y + direction.y,
        };
        currentDirectionRef.current = direction;

        // Duvara çarpma kontrolü
        if (
          newHead.x < 0 ||
          newHead.x >= GRID_SIZE ||
          newHead.y < 0 ||
          newHead.y >= GRID_SIZE
        ) {
          handleGameOver();
          return prevSnake;
        }

        // Kendine çarpma kontrolü
        if (
          prevSnake.some(
            (segment) => segment.x === newHead.x && segment.y === newHead.y
          )
        ) {
          handleGameOver();
          return prevSnake;
        }

        const newSnake = [newHead, ...prevSnake];

        // Yem yeme kontrolü
        if (newHead.x === food.x && newHead.y === food.y) {
          setScore((s) => s + 10);
          setFood(generateFood(newSnake));
        } else {
          newSnake.pop(); // Yem yemediyse kuyruğu kısalt
        }

        return newSnake;
      });
    };

    const gameInterval = setInterval(moveSnake, GAME_SPEED);
    return () => clearInterval(gameInterval);
  }, [isPlaying, isGameOver, direction, food]);

  const handleGameOver = () => {
    setIsPlaying(false);
    setIsGameOver(true);
  };

  // ==========================================
  // 5. EKRAN TASARIMI (UI)
  // ==========================================
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0F172A" />

      {/* ÜST BİLGİ PANELİ */}
      <View style={styles.header}>
        <Text style={styles.title}>NEON SNAKE</Text>
        <View style={styles.scoreBadge}>
          <Text style={styles.scoreLabel}>SKOR</Text>
          <Text style={styles.scoreValue}>{score}</Text>
        </View>
      </View>

      {/* OYUN ALANI (BOARD) */}
      <View style={styles.boardContainer}>
        <View
          style={[
            styles.board,
            { width: GRID_SIZE * CELL_SIZE, height: GRID_SIZE * CELL_SIZE },
          ]}>
          {/* Yılan */}
          {snake.map((segment, index) => {
            const isHead = index === 0;
            return (
              <View
                key={`${segment.x}-${segment.y}-${index}`}
                style={[
                  styles.cell,
                  {
                    width: CELL_SIZE - 2,
                    height: CELL_SIZE - 2,
                    left: segment.x * CELL_SIZE + 1,
                    top: segment.y * CELL_SIZE + 1,
                    backgroundColor: isHead ? '#34D399' : '#10B981',
                    borderRadius: isHead ? 6 : 4,
                    zIndex: isHead ? 2 : 1,
                  },
                ]}
              />
            );
          })}

          {/* Yem */}
          <View
            style={[
              styles.food,
              {
                width: CELL_SIZE - 4,
                height: CELL_SIZE - 4,
                left: food.x * CELL_SIZE + 2,
                top: food.y * CELL_SIZE + 2,
              },
            ]}
          />

          {/* BAŞLANGIÇ VEYA GAME OVER EKRANI (OVERLAY) */}
          {(!isPlaying || isGameOver) && (
            <View style={styles.overlay}>
              {isGameOver ? (
                <>
                  <Text style={styles.gameOverText}>OYUN BİTTİ!</Text>
                  <Text style={styles.finalScoreText}>Skorun: {score}</Text>

                  {/* Skor Kaydetme Alanı */}
                  {score > 0 && !scoreSaved && (
                    <View style={styles.saveContainer}>
                      <TextInput
                        style={styles.input}
                        placeholder="Adını gir..."
                        placeholderTextColor="#94A3B8"
                        value={playerName}
                        onChangeText={setPlayerName}
                        maxLength={15}
                      />
                      <TouchableOpacity
                        style={styles.saveButton}
                        onPress={saveScoreToSupabase}
                        disabled={submittingScore}>
                        {submittingScore ? (
                          <ActivityIndicator color="#0F172A" />
                        ) : (
                          <Text style={styles.saveButtonText}>Skoru Kaydet</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  )}

                  {scoreSaved && (
                    <Text style={styles.savedMessage}>✓ Skorun tabloya eklendi!</Text>
                  )}
                </>
              ) : (
                <Text style={styles.welcomeText}>Hazır mısın?</Text>
              )}

              <TouchableOpacity style={styles.playButton} onPress={startGame}>
                <Text style={styles.playButtonText}>
                  {isGameOver ? 'TEKRAR OYNA' : 'OYUNA BAŞLA'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>

      {/* OYUN KONTROLLERİ VEYA LİDERLİK TABLOSU */}
      {isPlaying ? (
        <View style={styles.controlsContainer}>
          <TouchableOpacity
            style={styles.controlBtn}
            onPress={() => changeDirection({ x: 0, y: -1 })}>
            <Text style={styles.controlText}>▲</Text>
          </TouchableOpacity>
          <View style={styles.middleRow}>
            <TouchableOpacity
              style={styles.controlBtn}
              onPress={() => changeDirection({ x: -1, y: 0 })}>
              <Text style={styles.controlText}>◀</Text>
            </TouchableOpacity>
            <View style={{ width: 65 }} />
            <TouchableOpacity
              style={styles.controlBtn}
              onPress={() => changeDirection({ x: 1, y: 0 })}>
              <Text style={styles.controlText}>▶</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={styles.controlBtn}
            onPress={() => changeDirection({ x: 0, y: 1 })}>
            <Text style={styles.controlText}>▼</Text>
          </TouchableOpacity>
        </View>
      ) : (
        /* LİDERLİK TABLOSU */
        <View style={styles.leaderboardContainer}>
          <View style={styles.leaderboardHeader}>
            <Text style={styles.leaderboardTitle}>🏆 EN İYİ OYUNCULAR</Text>
            <TouchableOpacity onPress={fetchLeaderboard}>
              <Text style={styles.refreshText}>Yenile</Text>
            </TouchableOpacity>
          </View>

          {!isSupabaseConfigured ? (
            <Text style={styles.warningText}>
              Supabase bağlantısı henüz yapılmadı. Kodun üst kısmından URL ve Key ekleyin.
            </Text>
          ) : loadingScores ? (
            <ActivityIndicator color="#10B981" style={{ marginTop: 20 }} />
          ) : (
            <FlatList
              data={leaderboard}
              keyExtractor={(item) => item.id.toString()}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <Text style={styles.emptyText}>Henüz skor kaydedilmemiş. İlk sen ol!</Text>
              }
              renderItem={({ item, index }) => (
                <View style={styles.leaderRow}>
                  <View style={styles.leaderLeft}>
                    <Text
                      style={[
                        styles.rankText,
                        index === 0 && { color: '#FBBF24' },
                        index === 1 && { color: '#E2E8F0' },
                        index === 2 && { color: '#D97706' },
                      ]}>
                      #{index + 1}
                    </Text>
                    <Text style={styles.playerNameText}>{item.player_name}</Text>
                  </View>
                  <Text style={styles.playerScoreText}>{item.score}</Text>
                </View>
              )}
            />
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

// ==========================================
// 6. ŞIK & MODERN STİLLER (STYLESHEET)
// ==========================================
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A', // Derin gece mavisi arka plan
    alignItems: 'center',
    paddingTop: 10,
  },
  header: {
    width: '90%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
    paddingHorizontal: 5,
  },
  title: {
    fontSize: 26,
    fontWeight: '900',
    color: '#10B981',
    letterSpacing: 2,
    textShadowColor: 'rgba(16, 185, 129, 0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  scoreBadge: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  scoreLabel: {
    fontSize: 10,
    color: '#94A3B8',
    fontWeight: '700',
  },
  scoreValue: {
    fontSize: 20,
    fontWeight: '800',
    color: '#F8FAFC',
  },
  boardContainer: {
    padding: 4,
    backgroundColor: '#1E293B',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#334155',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  board: {
    backgroundColor: '#0B1120',
    borderRadius: 12,
    position: 'relative',
    overflow: 'hidden',
  },
  cell: {
    position: 'absolute',
  },
  food: {
    position: 'absolute',
    backgroundColor: '#F43F5E', // Neon Pembe/Kırmızı Yem
    borderRadius: 50,
    shadowColor: '#F43F5E',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    zIndex: 10,
  },
  welcomeText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#F8FAFC',
    marginBottom: 20,
  },
  gameOverText: {
    fontSize: 28,
    fontWeight: '900',
    color: '#F43F5E',
    letterSpacing: 1.5,
  },
  finalScoreText: {
    fontSize: 18,
    color: '#CBD5E1',
    marginTop: 5,
    marginBottom: 15,
    fontWeight: '600',
  },
  saveContainer: {
    flexDirection: 'row',
    marginBottom: 15,
    width: '90%',
  },
  input: {
    flex: 1,
    backgroundColor: '#1E293B',
    color: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#475569',
    marginRight: 8,
    fontSize: 14,
  },
  saveButton: {
    backgroundColor: '#38BDF8',
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 10,
  },
  saveButtonText: {
    color: '#0F172A',
    fontWeight: 'bold',
    fontSize: 14,
  },
  savedMessage: {
    color: '#34D399',
    fontWeight: 'bold',
    marginBottom: 15,
    fontSize: 14,
  },
  playButton: {
    backgroundColor: '#10B981',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 14,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 5,
  },
  playButtonText: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1,
  },
  controlsContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  middleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 6,
  },
  controlBtn: {
    width: 65,
    height: 65,
    backgroundColor: '#1E293B',
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  controlText: {
    color: '#38BDF8',
    fontSize: 24,
    fontWeight: 'bold',
  },
  leaderboardContainer: {
    flex: 1,
    width: '90%',
    backgroundColor: '#1E293B',
    marginTop: 16,
    marginBottom: 10,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  leaderboardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  leaderboardTitle: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  refreshText: {
    color: '#38BDF8',
    fontSize: 13,
    fontWeight: '600',
  },
  leaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(51, 65, 85, 0.5)',
  },
  leaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rankText: {
    color: '#94A3B8',
    fontWeight: '800',
    width: 30,
    fontSize: 14,
  },
  playerNameText: {
    color: '#F1F5F9',
    fontSize: 15,
    fontWeight: '600',
  },
  playerScoreText: {
    color: '#10B981',
    fontSize: 16,
    fontWeight: '800',
  },
  warningText: {
    color: '#FBBF24',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 15,
  },
  emptyText: {
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 20,
    fontSize: 14,
  },
});