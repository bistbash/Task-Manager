import "../styles/globals.css";
import TitleBar from "../components/titleBar";

export default function App({ Component, pageProps }) {
  return (
    <>
      <TitleBar />
      <Component {...pageProps} />
    </>
  );
}
