import type {Metadata,Viewport} from "next";
import "./aurora.css";
import "./home.css";
import "./protocol.css";
import "./experience.css";
export const metadata:Metadata={title:"AURORA RH · Ingenio con alas",description:"Candidatos, personas, jornadas y respaldo documental.",manifest:"/aurora-rh/manifest.webmanifest",applicationName:"AURORA RH",appleWebApp:{capable:true,title:"AURORA RH",statusBarStyle:"black-translucent"},icons:{icon:"/aurora-rh/icon-192.png",apple:"/aurora-rh/icon-192.png"},robots:{index:false,follow:false}};
export const viewport:Viewport={width:"device-width",initialScale:1,viewportFit:"cover",themeColor:"#0d111a"};
export default function AuroraLayout({children}:{children:React.ReactNode}){return children;}
