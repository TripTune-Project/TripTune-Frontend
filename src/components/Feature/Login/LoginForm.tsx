'use client';

import React, { useState, Suspense } from 'react';
import { useForm } from 'react-hook-form';
import { validateEmail } from '@/utils/validation';
import styles from '@/styles/Login.module.css';
import { useRouter } from 'next/navigation';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Image from 'next/image';
import kakao from '../../../../public/assets/icons/ic_kakao_vector.png';
import naver from '../../../../public/assets/icons/ic_naver_vector.png';
import VerificationLoading from '@/components/Common/VerificationLoading';
import { loginUser } from '@/apis/Login/loginApi';
import saveLocalContent from '@/utils/saveLocalContent';

interface LoginFormData {
  email: string;
  password: string;
}

const LoginForm = () => {
  const router = useRouter();
  const { setEncryptedCookie } = saveLocalContent();

  const [errorMessage, setErrorMessage] = useState('');
  const [openSnackbar, setOpenSnackbar] = useState(false);
  // 성공하면 페이지가 바뀔 때까지 버튼을 막아 둔다.
  // 두 번 로그인하면 서버에는 두 번째 갱신 토큰이 남는데, 쿠키는 첫 번째 것일 수 있다
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<LoginFormData>({
    mode: 'onChange',
  });

  const onSubmit = async (data: LoginFormData) => {
    setIsLoggingIn(true);
    try {
      const response = await loginUser(data);
      const { accessToken, nickname } = response.data;

      setEncryptedCookie('accessToken', accessToken);
      setEncryptedCookie('nickname', nickname);

      const redirectPath = localStorage.getItem('redirectAfterLogin') || '/';
      localStorage.removeItem('redirectAfterLogin');
      // 페이지를 새로 불러와, 이전 사용자가 이 탭에서 본 프로필·일정이 남지 않게 한다.
      // replace: 뒤로 가기로 비밀번호가 입력된 로그인 화면이 다시 나오지 않게 한다
      window.location.replace(redirectPath);
    } catch (error: any) {
      setIsLoggingIn(false);
      setErrorMessage(error.message);
      setOpenSnackbar(true);
      console.error('로그인 에러:', error);
    }
  };

  const closeSnackbar = () => {
    setOpenSnackbar(false);
  };

  const handleKakaoLogin = () => {
    router.push('https://www.triptune.co.kr/oauth2/authorization/kakao');
  };

  const handleNaverLogin = () => {
    router.push('https://www.triptune.co.kr/oauth2/authorization/naver');
  };

  const handleFindPassword = () => {
    router.push('/Find');
  };

  return (
    <Suspense fallback={<VerificationLoading />}>
      <div className={styles.loginBackground}>
        <div className={styles.loginContainer}>
          <div className={styles.loginTitle}>로그인</div>
          <form onSubmit={handleSubmit(onSubmit)} className={styles.loginForm}>
            <div className={styles.inputGroup}>
              <input
                placeholder='이메일'
                {...register('email', {
                  required: '이메일를 입력해주세요.',
                  validate: validateEmail,
                })}
                className={errors.email ? styles.inputError : styles.input}
              />
              {errors.email && (
                <p className={styles.errorText}>{errors.email.message}</p>
              )}
            </div>
            <div className={styles.inputGroup}>
              <input
                type='password'
                placeholder='비밀번호'
                {...register('password', {
                  required: '비밀번호를 입력해주세요.',
                  // 특수문자 종류는 가입·변경 때만 따진다. 예전에 만든 비밀번호로도 로그인할 수 있어야 한다
                  pattern: {
                    value: /^.{8,15}$/,
                    message:
                      '비밀번호는 8~15자의 영문, 숫자, 특수문자 조합이어야 합니다.',
                  },
                })}
                className={errors.password ? styles.inputError : styles.input}
              />
              {errors.password && (
                <p className={styles.errorText}>{errors.password.message}</p>
              )}
            </div>

            <button
              type='submit'
              className={styles.submitButton}
              disabled={!isValid || isLoggingIn}
            >
              로그인
            </button>
          </form>

          <div className={styles.linkContainer}>
            <span className={styles.findPassword} onClick={handleFindPassword}>
              비밀번호 찾기
            </span>{' '}
            |{' '}
            <span className={styles.join} onClick={() => router.push('/Join')}>
              회원가입
            </span>
          </div>

          <div className={styles.socialLoginContainer}>
            <div className={styles.hrContainer}>
              <hr className={styles.hrStyle} />
              <span className={styles.hrText}>간편 로그인</span>
              <hr className={styles.hrStyle} />
            </div>
            <button onClick={handleKakaoLogin} className={styles.kakaoButton}>
              <Image
                src={kakao}
                alt={'kakao 로그인'}
                width={21}
                height={21}
                priority
              />
              카카오로 시작하기
            </button>
            <button onClick={handleNaverLogin} className={styles.naverButton}>
              <Image src={naver} alt={'naver 로그인'} width={21} height={21} />
              네이버로 시작하기
            </button>
          </div>

          <Snackbar
            open={openSnackbar}
            autoHideDuration={3000}
            onClose={closeSnackbar}
            anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
          >
            <Alert
              onClose={closeSnackbar}
              severity='error'
              sx={{ width: '100%' }}
            >
              {errorMessage}
            </Alert>
          </Snackbar>
        </div>
      </div>
    </Suspense>
  );
};

export default LoginForm;
