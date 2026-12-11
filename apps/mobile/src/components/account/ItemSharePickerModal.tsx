import { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n, visualRowDirection, physicalReadingStart } from '../../lib/i18n';
import { supabase } from '../../lib/supabase';
import { extractFunctionErrorCode } from '../../lib/functionError';
import { colors } from '../../theme';
import { ErrorModal } from '../ErrorModal';
import type { SessionParticipant } from './useSessionParticipants';

// "Split this item with table-mates" (2026-12-03, explicit user request) —
// visually mirrors bill-summary.tsx's own inline friend-picker (checkbox
// Ionicons + avatar + name rows, a "select all" shortcut), but its own
// component here (not inlined into AccountScreen.tsx, which is already
// large) because its candidate list is DELIBERATELY different: every
// active table member except the viewer, not scoped to personal-account-
// linking eligibility — the explicit scope decision for this feature is
// that item-sharing works ACROSS independent accounts, not just within a
// diner's own linked billing group.
export function ItemSharePickerModal({
  visible,
  onClose,
  sessionId,
  orderItemIds,
  itemLabel,
  multiple = false,
  participants,
  viewerParticipantId,
  mode = 'propose',
  shareRequestId,
  initialAcceptedParticipantIds,
}: {
  visible: boolean;
  onClose: () => void;
  sessionId: string;
  // "Each dish manages itself" (2026-12-07, explicit user request): in
  // 'edit' mode this is always exactly ONE dish's own underlying
  // order_items (the merged row whose icon was tapped — see
  // AccountScreen.tsx's own editingShareItem) — never a whole multi-dish
  // bundle. respond-to-item-share's remove_invitees/add_invitees now take
  // this same list as their own required scope and transparently split a
  // still-bundled request the first time one of its dishes diverges from
  // the others, so this component never needs to know or care whether
  // that split has already happened.
  orderItemIds: string[];
  itemLabel: string;
  // True when orderItemIds spans more than one distinct dish — propose
  // mode only (2026-12-06, "select several dishes, one combined request",
  // explicit user choice). Edit mode is always exactly one dish now, so
  // this is never true there.
  multiple?: boolean;
  participants: SessionParticipant[];
  viewerParticipantId: string;
  // "ניהול שיתוף" (2026-12-06, explicit user request): the orderer's own
  // tap on an ALREADY-active (resolved-with-an-acceptance) icon reuses this
  // exact same table-mates list, pre-checked for whoever already accepted
  // on THIS dish, instead of a brand new empty picker. 'edit' requires
  // shareRequestId + initialAcceptedParticipantIds; unchecking someone
  // already accepted calls respond-to-item-share's own 'remove_invitees',
  // and checking someone who WASN'T already accepted calls its
  // 'add_invitees' instead (2026-12-06, explicit follow-up request: "גם
  // לבטל וגם להוסיף בהתאם") — both reuse the exact same checkbox
  // interaction, every row toggleable regardless of its starting state,
  // with the diff against initialAcceptedParticipantIds at confirm time
  // deciding which of the two calls (either, or both) actually fires.
  mode?: 'propose' | 'edit';
  shareRequestId?: string;
  initialAcceptedParticipantIds?: string[];
}) {
  const { t, isRTL } = useI18n();
  const rowDirection = visualRowDirection(isRTL);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(mode === 'edit' ? (initialAcceptedParticipantIds ?? []) : []));
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const candidates = participants.filter((p) => p.participantId !== viewerParticipantId && p.leftAt === null);
  const acceptedIdSet = new Set(initialAcceptedParticipantIds ?? []);

  function toggle(participantId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(participantId)) next.delete(participantId);
      else next.add(participantId);
      return next;
    });
  }

  function handleClose() {
    setSelectedIds(new Set(mode === 'edit' ? (initialAcceptedParticipantIds ?? []) : []));
    onClose();
  }

  async function handleConfirm() {
    if (submitting) return;
    if (mode === 'edit') {
      const removedIds = (initialAcceptedParticipantIds ?? []).filter((id) => !selectedIds.has(id));
      const addedIds = Array.from(selectedIds).filter((id) => !acceptedIdSet.has(id));
      if ((removedIds.length === 0 && addedIds.length === 0) || !shareRequestId) return;
      setSubmitting(true);
      // Two independent calls when both happen at once (unchecking someone
      // and checking someone else in the same confirm tap) — each targets
      // a disjoint set of invite rows, so there's no ordering dependency
      // between them. order_item_ids is always THIS dish's own ids —
      // respond-to-item-share itself decides whether that means acting on
      // the request as-is or splitting it first (see its own comment).
      if (removedIds.length > 0) {
        const { error } = await supabase.functions.invoke('respond-to-item-share', {
          body: { session_id: sessionId, share_request_id: shareRequestId, action: 'remove_invitees', invitee_participant_ids: removedIds, order_item_ids: orderItemIds },
        });
        if (error) {
          setSubmitting(false);
          setErrorMessage(t('itemSharePickerEditFailedMessage'));
          return;
        }
      }
      if (addedIds.length > 0) {
        const { error } = await supabase.functions.invoke('respond-to-item-share', {
          body: { session_id: sessionId, share_request_id: shareRequestId, action: 'add_invitees', invitee_participant_ids: addedIds, order_item_ids: orderItemIds },
        });
        if (error) {
          setSubmitting(false);
          setErrorMessage(t('itemSharePickerEditFailedMessage'));
          return;
        }
      }
      setSubmitting(false);
      onClose();
      return;
    }
    if (selectedIds.size === 0) return;
    setSubmitting(true);
    const { error } = await supabase.functions.invoke('propose-item-share', {
      body: { session_id: sessionId, order_item_ids: orderItemIds, invitee_participant_ids: Array.from(selectedIds) },
    });
    setSubmitting(false);
    if (error) {
      const code = await extractFunctionErrorCode(error);
      setErrorMessage(
        code === 'ITEM_ALREADY_SHARED'
          ? t('itemSharePickerAlreadySharedMessage')
          : code === 'PARTICIPANT_ALREADY_LEFT'
            ? t('itemSharePickerParticipantLeftMessage')
            : t('itemSharePickerFailedMessage'),
      );
      return;
    }
    setSelectedIds(new Set());
    onClose();
  }

  // Edit mode's own confirm gate: nothing to send until something actually
  // changed from the starting accepted set, either direction.
  const editHasChanges =
    mode === 'edit' &&
    ((initialAcceptedParticipantIds ?? []).some((id) => !selectedIds.has(id)) || Array.from(selectedIds).some((id) => !acceptedIdSet.has(id)));
  const confirmDisabled = submitting || (mode === 'edit' ? !editHasChanges : selectedIds.size === 0);

  return (
    <>
      <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={handleClose}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-sm rounded-2xl bg-white p-5">
            <Text className="mb-1 text-lg font-bold text-[#1B2430]" style={{ textAlign: physicalReadingStart(isRTL) }}>
              {t(mode === 'edit' ? 'itemSharePickerEditTitle' : multiple ? 'itemSharePickerTitlePlural' : 'itemSharePickerTitle')}
            </Text>
            <Text className="mb-1 text-sm font-semibold" style={{ color: colors.royalBlue, textAlign: physicalReadingStart(isRTL) }}>
              {itemLabel}
            </Text>
            <Text className="mb-4 text-sm leading-5 text-[#6E6A61]" style={{ textAlign: physicalReadingStart(isRTL) }}>
              {t(mode === 'edit' ? 'itemSharePickerEditInstruction' : multiple ? 'itemSharePickerInstructionPlural' : 'itemSharePickerInstruction')}
            </Text>
            {candidates.length === 0 ? (
              <Text className="mb-2 py-4 text-center text-sm text-[#9CA3AF]">{t('itemSharePickerEmpty')}</Text>
            ) : (
              <>
                {candidates.length > 1 &&
                  (() => {
                    const allSelected = candidates.every((p) => selectedIds.has(p.participantId));
                    return (
                      <Pressable
                        onPress={() => setSelectedIds(allSelected ? new Set() : new Set(candidates.map((p) => p.participantId)))}
                        className="items-center gap-3 pb-2.5"
                        style={{ flexDirection: rowDirection, borderBottomWidth: 1, borderColor: colors.border, marginBottom: 4 }}
                      >
                        <Ionicons name={allSelected ? 'checkbox' : 'square-outline'} size={22} color={allSelected ? colors.royalBlue : colors.textMuted} />
                        <Text className="flex-1 text-sm font-semibold" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
                          {t('itemSharePickerSelectAll')}
                        </Text>
                      </Pressable>
                    );
                  })()}
                <ScrollView style={{ maxHeight: 280 }}>
                  {candidates.map((participant) => {
                    const checked = selectedIds.has(participant.participantId);
                    return (
                      <Pressable
                        key={participant.participantId}
                        onPress={() => toggle(participant.participantId)}
                        className="items-center gap-3 py-2.5"
                        style={{ flexDirection: rowDirection }}
                      >
                        <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={22} color={checked ? colors.royalBlue : colors.textMuted} />
                        {participant.photoUrl ? (
                          <Image source={{ uri: participant.photoUrl }} style={{ height: 32, width: 32, borderRadius: 16 }} />
                        ) : (
                          <View className="items-center justify-center rounded-full" style={{ height: 32, width: 32, backgroundColor: colors.royalBlue }}>
                            <Text className="text-xs font-bold text-white">{(participant.displayName ?? '?').charAt(0)}</Text>
                          </View>
                        )}
                        <Text className="flex-1 text-sm" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
                          {participant.displayName}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </>
            )}
            <View className="mt-4" style={{ flexDirection: rowDirection, gap: 10 }}>
              <Pressable onPress={handleClose} disabled={submitting} className="flex-1 items-center rounded-lg border py-3" style={{ borderColor: colors.border }}>
                <Text className="font-semibold" style={{ color: colors.ink }}>
                  {t('back')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void handleConfirm()}
                disabled={confirmDisabled}
                className="flex-1 items-center rounded-lg py-3"
                style={{ backgroundColor: colors.royalBlue, opacity: confirmDisabled ? 0.6 : 1 }}
              >
                <Text className="font-semibold text-white">{t(mode === 'edit' ? 'itemSharePickerEditConfirm' : 'itemSharePickerConfirm')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <ErrorModal
        visible={errorMessage !== null}
        title={t(mode === 'edit' ? 'itemSharePickerEditFailedTitle' : 'itemSharePickerFailedTitle')}
        message={errorMessage ?? ''}
        dismissLabel={t('gotIt')}
        onDismiss={() => setErrorMessage(null)}
      />
    </>
  );
}
