import { useState } from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  TextInput,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { colors } from '../theme';

const REASONS = [
  { key: 'spam', label: 'Спам або шахрайство' },
  { key: 'sexual', label: 'Недоречний чи сексуальний контент' },
  { key: 'violence', label: 'Насильство або небезпечні дії' },
  { key: 'harassment', label: 'Цькування чи образи' },
  { key: 'other', label: 'Інше' },
];

type Props = {
  visible: boolean;
  videoId: string;
  onClose: () => void;
};

export default function ReportSheet({ visible, videoId, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);

  const close = () => {
    if (sending) return;
    setReason(null);
    setDetails('');
    onClose();
  };

  const send = async () => {
    if (!reason) return;
    setSending(true);
    const { error } = await supabase
      .from('reports')
      .insert({ video_id: videoId, reason, details: details.trim() });
    setSending(false);

    if (error) {
      if (error.code === '23505') {
        Alert.alert('Скаргу вже надіслано', 'Ви вже скаржились на це відео.');
        close();
      } else {
        Alert.alert('Не вдалося надіслати', error.message);
      }
      return;
    }

    Alert.alert('Дякуємо', 'Ми розглянемо вашу скаргу.');
    close();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdrop} onPress={close} />

        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.header}>
            <Text style={styles.title}>Поскаржитись на відео</Text>
            <Pressable onPress={close} hitSlop={12}>
              <Ionicons name="close" size={26} color={colors.text} />
            </Pressable>
          </View>

          {REASONS.map((r) => (
            <Pressable key={r.key} style={styles.row} onPress={() => setReason(r.key)}>
              <Text style={styles.rowText}>{r.label}</Text>
              <Ionicons
                name={reason === r.key ? 'radio-button-on' : 'radio-button-off'}
                size={22}
                color={reason === r.key ? colors.accent : colors.inactive}
              />
            </Pressable>
          ))}

          <TextInput
            style={styles.input}
            value={details}
            onChangeText={setDetails}
            placeholder="Деталі (необов'язково)"
            placeholderTextColor={colors.placeholder}
            maxLength={300}
            multiline
            blurOnSubmit
            returnKeyType="done"
            editable={!sending}
          />

          <Pressable
            style={[styles.button, (!reason || sending) && { opacity: 0.5 }]}
            onPress={send}
            disabled={!reason || sending}
          >
            {sending ? (
              <ActivityIndicator color={colors.onAccent} />
            ) : (
              <Text style={styles.buttonText}>Надіслати</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  title: { color: colors.text, fontSize: 17, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowText: { color: colors.text, fontSize: 15, flex: 1, paddingRight: 12 },
  input: {
    backgroundColor: colors.surfaceLight,
    color: colors.text,
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    minHeight: 60,
    marginTop: 12,
    textAlignVertical: 'top',
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  buttonText: { color: colors.onAccent, fontSize: 16, fontWeight: '700' },
});