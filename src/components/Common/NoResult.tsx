import React from 'react';
import Image from 'next/image';
import emtpyBookmarkIcon from '../../../public/assets/images/마이페이지/emtpyBookmarkIcon.png';
import AlertIcon from '../../../public/assets/images/여행지 탐색/홈화면/alertIcon.png';

interface NoResultLayoutProps {
  // 호출부에서 컨테이너 크기를 직접 지정할 때 사용 (예: 일정 편집 사이드바의 좁은 검색 패널)
  containerStyle?: React.CSSProperties;
  // 검색에 실패한 이유 (서버가 보낸 문구). 있으면 철자 안내 대신 보여준다
  description?: string;
}

export default function NoResultLayout({
  containerStyle,
  description,
}: NoResultLayoutProps = {}) {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
  const isTravelPage = pathname.includes('/Travel');
  const isBookmarkPage = pathname.includes('/MyPage');
  const isSchedulePage =
    pathname.includes('/Schedule') || (!isTravelPage && !isBookmarkPage);
  
  let containerStyles: React.CSSProperties = {};
  
  if (isTravelPage) {
    containerStyles = {
      width: '100%',
      height: '678px', // Figma: 지도(749px) 높이에 맞춰 검색바+간격 아래 박스가 하단 정렬되도록
      borderRadius: '10px',
    };
  } else if (isBookmarkPage) {
    containerStyles = {
      width: '948px',
      height: '490px',
      borderRadius : '20px'
    };
  } else if (isSchedulePage) {
    containerStyles = {
      width: '1297px',
      height: '600px',
      marginTop: '17px',
    };
  }
  
  const styles = {
    noScheduleContainer: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#555',
      border: '1px solid #d9d9d9',
      backgroundColor: '#ffffff',
      ...containerStyles,
      ...containerStyle, // 호출부에서 넘긴 값이 최우선
    } as React.CSSProperties,
    
    noText: {
      marginTop: '40px',
      color: '#666',
      textAlign: 'center',
      fontFamily: 'Inter',
      fontSize: '18px',
      fontStyle: 'normal',
      fontWeight: 600,
      lineHeight: '135%', // 24.3px
    } as React.CSSProperties,
    
    noBookmark: {
      marginTop: '20px',
      color: '#848282',
      textAlign: 'center',
      fontFamily: 'Inter',
      fontSize: '16px',
      fontStyle: 'normal',
      fontWeight: 400,
      lineHeight: '140%', // 22.4px
    } as React.CSSProperties,
  };
  
  return (
    <div style={styles.noScheduleContainer}>
      <Image
        src={isBookmarkPage ? emtpyBookmarkIcon : AlertIcon}
        alt={isBookmarkPage ? 'empty-bookmark' : 'no-schedule-root'}
        width={isBookmarkPage ? 206 : 80}
        height={isBookmarkPage ? 118 : 80}
      />
      
      <div style={styles.noText}>
        {isBookmarkPage
          ? '북마크한 여행지가 없습니다.'
          : '검색 결과가 없습니다.'}
      </div>
      
      <div style={styles.noBookmark}>
        {isBookmarkPage
          ? '관심있는 여행지의 북마크를 추가해보세요!'
          : description || '검색어의 철자와 띄어쓰기가 정확한지 확인해주세요.'}
      </div>
    </div>
  );
}
