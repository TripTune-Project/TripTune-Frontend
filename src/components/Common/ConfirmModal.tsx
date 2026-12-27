import React from 'react';
import styled, { keyframes } from 'styled-components';
import AlertModal from '@/components/Common/AlertModal';

interface ConfirmModalProps {
  isOpen: boolean;
  // ConfirmationModalMessage의 문구
  message: {
    title: string;
    description: string;
    cancelButton: string;
    confirmButton: string;
  };
  onClose: () => void;
  onConfirm: () => void;
}

// 되돌리기 어려운 동작을 하기 전에 한 번 더 묻는 창
const ConfirmModal = ({
  isOpen,
  message,
  onClose,
  onConfirm,
}: ConfirmModalProps) => {
  return (
    <AlertModal isOpen={isOpen} onClose={onClose}>
      <ModalContent>
        <Title>{message.title}</Title>
        <Description>{message.description}</Description>
        <ButtonContainer>
          <CancelButton onClick={onClose}>{message.cancelButton}</CancelButton>
          <ConfirmButton onClick={onConfirm}>
            {message.confirmButton}
          </ConfirmButton>
        </ButtonContainer>
      </ModalContent>
    </AlertModal>
  );
};

export default ConfirmModal;

const ModalContent = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 15px;
`;

const Title = styled.h2`
  margin-top: 25px;
  font-size: 18px;
  font-weight: bold;
  margin-bottom: 10px;
`;

const Description = styled.p`
  color: #666;
  font-size: 15px;
  font-style: normal;
  font-weight: 400;
  line-height: normal;
  margin-bottom: 40px;
  word-break: keep-all; /* 닉네임이 길어도 단어 중간에서 줄이 바뀌지 않게 */
  overflow-wrap: anywhere;
`;

// 모달 폭을 다 쓰고 그 안에서 가운데 정렬: 좁은 화면(320px)에서는 두 버튼(153px)이 같이 줄어든다
const ButtonContainer = styled.div`
  display: flex;
  justify-content: center;
  gap: 10px;
  width: 100%;

  & > button {
    flex: 0 1 153px;
    min-width: 0;
  }
`;

const BaseButton = styled.button`
  font-size: 14px;
  font-weight: bold;
  cursor: pointer;
  transition: background 0.3s ease;
`;

const CancelButton = styled(BaseButton)`
  height: 40px;
  width: 153px;
  background: #f0f0f0;
  color: #333;
  border: 1px solid #ccc;

  &:hover {
    background: #e0e0e0;
  }
`;

// 휴대폰에서 메뉴를 빠르게 두 번 누르면 두 번째가 방금 뜬 확인 버튼에 닿는다.
// 묻기도 전에 실행되지 않도록, 창이 뜨고 0.5초 동안은 확인 버튼이 눌리지 않게 한다
const ignoreTap = keyframes`
  from, to {
    pointer-events: none;
  }
`;

const ConfirmButton = styled(BaseButton)`
  animation: ${ignoreTap} 0.5s;
  height: 40px;
  width: 153px;
  background: #76adac;
  color: #fff;
  border: none;

  &:hover {
    background: #5a8f8e;
  }
`;
