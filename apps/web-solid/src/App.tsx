import { Title } from "@solidjs/meta";
import { Loading } from "solid-js";
import Nav from "./components/Nav";
import { Router } from "./router";
import "client-css/global.scss";

const App = () => {
  return (
    <Router>
      {props => (
        <>
          <Title>てる子</Title>
          <Nav />
          <Loading fallback={<main>Loading…</main>}>{props.children}</Loading>
        </>
      )}
    </Router>
  );
};

export default App;
