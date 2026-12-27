import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import styled from 'styled-components';
import useMediaQuery from '@mui/material/useMediaQuery';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';
import { FreeMode, Navigation, Pagination } from 'swiper/modules';
import styles from '@/styles/onBoard.module.css';
import locationIcon from '../../../../public/assets/images/메인화면/main_slideMapIcon.png';
import triptuneIcon from '../../../../public/assets/images/로고/triptuneIcon-removebg.png';
import { homePopularTravelList } from '@/apis/Home/homeApi';
import Loading from '@/components/Common/DataLoading';
import { truncateText } from '@/utils';

/**
 * 여행지 아이템 인터페이스
 */
interface TravelItem {
  placeId: number;
  address: string;
  detailAddress: string;
  placeName: string;
  thumbnailUrl: string | null;
}

/**
 * API 응답 인터페이스
 */
interface HomePopularTravelResponse {
  success: boolean;
  data: TravelItem[];
  message?: string;
}

/**
 * 스와이퍼 컨테이너 스타일 컴포넌트
 */
const StyledSwiperContainer = styled.div`
  overflow-x: clip;
  overflow-y: visible;
  position: relative;
  width: 100%;
  max-width: 1356px;
  margin: 0 auto;
  padding: 0 70px 8px 0;

  @media (max-width: 767px) {
    /* 카드가 화면 양 끝까지 이어져 보이도록 바깥 여백(1rem)만큼 넓힌다 */
    width: auto;
    margin: 0 -1rem;
    padding: 0 0 8px;

    /* 넓힌 만큼의 여백은 스크롤되는 줄 안쪽에 둔다 */
    .swiper-wrapper {
      box-sizing: border-box;
      padding: 0 1rem;
      /* iOS 16.4 이하는 Swiper의 중첩 CSS를 읽지 못해 여기서 직접 켠다 */
      overflow-x: auto;
    }

    /* 한 화면에 3개. 세 번째는 끝이 살짝 잘려 옆으로 더 있다는 것을 알린다 */
    .swiper-slide {
      width: min(31vw, 150px);
    }
  }
`;

/**
 * 이전 버튼 스타일 컴포넌트
 */
const StyledSwiperButtonPrev = styled.div`
  position: absolute;
  top: 50%;
  width: 60px;
  height: 60px;
  left: 10px;
  transform: translateY(-50%);
  background: none;
  border: none;
  cursor: pointer;
  z-index: 10;
  user-select: none;

  @media (max-width: 767px) {
    display: none;
  }

  &::after {
    content: '';
    display: block;
    width: 60px;
    height: 60px;
    background-size: cover;
    background-image: url('/assets/images/메인화면/main_slideLeftBtn.png');
  }
`;

/**
 * 다음 버튼 스타일 컴포넌트
 */
const StyledSwiperButtonNext = styled.div`
  position: absolute;
  top: 50%;
  width: 60px;
  height: 60px;
  right: -10px;
  transform: translateY(-50%);
  background: none;
  border: none;
  cursor: pointer;
  z-index: 10;
  user-select: none;

  @media (max-width: 767px) {
    display: none;
  }

  &::after {
    content: '';
    display: block;
    width: 60px;
    height: 60px;
    background-size: cover;
    background-image: url('/assets/images/메인화면/main_slideRightBtn.png');
  }
`;

/**
 * HomePagePopularTravel 컴포넌트 - 홈페이지 인기 여행지 섹션 구현
 * 주요 기능:
 * - 지역별 인기 여행지 필터링 및 표시
 * - 스와이퍼를 통한 여행지 목록 슬라이드 구현
 * - 여행지 상세 페이지로 이동 기능 제공
 */
const HomePagePopularTravel = () => {
  const router = useRouter();
  // 휴대폰: 손가락으로 민 만큼 넘어가고 마지막 카드에서 멈춘다.
  // 그보다 넓은 화면: 화살표로 한 장씩 넘기고 끝에서 처음으로 이어진다
  const isPhone = useMediaQuery('(max-width: 767px)');
  // 카드가 마지막으로 움직인 시각
  const movedAt = useRef(0);
  // 선택된 도시 상태
  const [selectedCity, setSelectedCity] = useState<string>('전체');
  // 여행지 목록 상태
  const [travelList, setTravelList] = useState<TravelItem[]>([]);
  // 로딩 상태
  const [loading, setLoading] = useState<boolean>(false);

  /**
   * 도시 이름과 API 요청 코드 매핑 객체
   */
  const cityMapping = useMemo(
    () => ({
      전체: 'all',
      서울: 'seoul',
      부산: 'busan',
      제주: 'jeju',
      경기: 'gyeonggi',
      강원: 'gangwon',
      경상: 'gyeongsang',
      전라: 'jeolla',
      충청: 'chungcheong',
    }),
    []
  ) as Record<string, string>;

  /**
   * 도시 버튼 클릭 핸들러
   * @param city 선택된 도시 이름
   */
  const handleCityClick = useCallback(
    async (city: string) => {
      setSelectedCity(city);
      const cityCode = cityMapping[city] || 'all';
      setLoading(true);
      const response: HomePopularTravelResponse = (await homePopularTravelList(
        cityCode
      )) as HomePopularTravelResponse;
      setLoading(false);
      if (response.success) {
        setTravelList(response.data);
      } else {
        setTravelList([]);
      }
    },
    [cityMapping]
  );

  // 컴포넌트 마운트 시 초기 데이터 로드
  useEffect(() => {
    handleCityClick('전체');
  }, [handleCityClick]);

  /**
   * 여행지 상세 페이지로 이동하는 핸들러
   * @param placeId 여행지 ID
   */
  const handleDetailClick = (placeId: number) => {
    // 미끄러지는 카드를 눌러 멈춘 것이면 상세로 넘어가지 않는다
    if (isPhone && Date.now() - movedAt.current < 300) return;
    router.push(`/Travel/${placeId}`);
  };

  return (
    <div className={styles.recommendedDestinations}>
      {/* 인기 여행지 제목 */}
      <h2 className={styles.chooseRecomend}>
        <Image src={triptuneIcon} alt='홈화면' width='30' height='30' />
        인기 여행지
      </h2>

      {/* 지역 선택 버튼 그룹 */}
      <div className={styles.onBoardChips}>
        {Object.keys(cityMapping).map((city) => (
          <button
            key={city}
            className={
              selectedCity === city
                ? styles.onBoardChooseBtn
                : styles.onBoardNoChooseBtn
            }
            onClick={() => handleCityClick(city)}
          >
            {city}
          </button>
        ))}
      </div>

      {/* 여행지 목록 표시 영역 */}
      {loading ? (
        <Loading />
      ) : travelList.length > 0 ? (
        <StyledSwiperContainer>
          {/* 여행지 슬라이더 */}
          <Swiper
            // 휴대폰은 브라우저 기본 스크롤(cssMode)로 민다.
            // 도중에 바꿀 수 없는 설정이라, 화면을 돌려 기준 폭을 넘으면 새로 만든다
            key={String(isPhone)}
            cssMode={isPhone}
            freeMode={isPhone}
            loop={!isPhone}
            onSetTranslate={() => {
              movedAt.current = Date.now();
            }}
            style={{ overflow: 'visible' }}
            modules={[FreeMode, Navigation, Pagination]}
            slidesPerView='auto'
            spaceBetween={10}
            breakpoints={{
              768: { slidesPerView: 3, spaceBetween: 20 },
              1280: { slidesPerView: 4, spaceBetween: 25 },
            }}
            navigation={{
              nextEl: '.popular-swiper-button-next',
              prevEl: '.popular-swiper-button-prev',
            }}
          >
            {/* 여행지 아이템 목록 */}
            {travelList.map((item) => (
              <SwiperSlide key={item.placeId}>
                <div
                  className={styles.imgSliderContainer}
                  onClick={() => handleDetailClick(item.placeId)}
                >
                  {item.thumbnailUrl ? (
                    <>
                      <Image
                        className={styles.sliderImg}
                        src={item.thumbnailUrl}
                        alt={item.placeName}
                        width={305}
                        height={203}
                        sizes='(max-width: 768px) 50vw, (max-width: 1200px) 25vw, 305px'
                      />
                    </>
                  ) : (
                    <div className={styles.noImage}>이미지 없음</div>
                  )}
                  <p className={styles.sliderTextP}>{item.placeName}</p>
                  <p className={styles.sliderTextPDetail}>
                    <Image
                      src={locationIcon}
                      alt='장소'
                      width={15}
                      height={21}
                    />
                    {truncateText(
                      `${item.address} ${item.detailAddress ?? ''}`,
                      21
                    )}
                  </p>
                </div>
              </SwiperSlide>
            ))}
          </Swiper>
          {/* 네비게이션 버튼 */}
          <StyledSwiperButtonPrev className='popular-swiper-button-prev' />
          <StyledSwiperButtonNext className='popular-swiper-button-next' />
        </StyledSwiperContainer>
      ) : (
        !loading && <p className={styles.noData}>데이터가 없습니다.</p>
      )}
    </div>
  );
};

export default HomePagePopularTravel;
