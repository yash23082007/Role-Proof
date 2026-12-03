import ReviewWorkspace from '../../components/ReviewWorkspace';
import { demoText } from '../../lib/demo-data';

export default function DemoPage() {
  return (
    <>
      <div className="demo-banner">
        <span>FICTIONAL SAMPLE</span>
        <p>
          Northstar Labs and all contact details in this example are synthetic.
        </p>
      </div>
      <ReviewWorkspace mode="demo" initialText={demoText} />
    </>
  );
}
