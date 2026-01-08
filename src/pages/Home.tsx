import { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  MessageCircle,
  Send,
  CheckCircle,
  XCircle,
  AlertCircle,
  FileText,
  Shield,
  CreditCard,
  ChevronRight,
  Loader2,
  ArrowLeft,
  Clock,
  DollarSign,
  Calendar,
  User,
  Phone,
  Mail,
  Edit
} from 'lucide-react'
import { callAIAgent } from '@/utils/aiAgent'
import type { NormalizedAgentResponse } from '@/utils/aiAgent'
import { cn } from '@/lib/utils'

// Agent IDs from PRD
const AGENT_IDS = {
  CUSTOMER_INTAKE: "6960023c5e0239738a83676e",
  DISPUTE_ORCHESTRATOR: "69600211566bcffb7aebab93",
  DECISION_PRESENTER: "69600254c57d451439d497dd"
}

// TypeScript interfaces from response schemas

// Customer Intake Agent Response
interface TransactionDetails {
  transaction_date: string;
  transaction_amount: number;
  merchant_name: string;
  card_last_four: string;
}

interface DisputeDetails {
  dispute_reason: string;
  dispute_category: string;
  customer_narrative: string;
  supporting_evidence: string[];
}

interface CustomerInfo {
  customer_name: string;
  contact_email: string;
  contact_phone: string;
}

interface IntakeResult {
  case_summary: string;
  transaction_details: TransactionDetails;
  dispute_details: DisputeDetails;
  customer_info: CustomerInfo;
  intake_status: string;
  missing_information: any[];
  next_actions: string[];
}

// Dispute Analysis Orchestrator Response
interface TransactionFindings {
  records_found: number;
  transaction_details: any;
  account_status: string;
}

interface ComplianceFindings {
  decision: string;
  justification: string;
  sop_references: any[];
}

interface RiskAssessment {
  risk_level: string;
  factors: string[];
}

interface AnalysisResult {
  case_summary: string;
  transaction_findings: TransactionFindings;
  compliance_findings: ComplianceFindings;
  preliminary_recommendation: string;
  recommendation_reasoning: string;
  risk_assessment: RiskAssessment;
  next_steps: string[];
}

// Decision Presenter Response
interface Explanation {
  customer_friendly_reason: string;
  key_factors: string[];
  timeline: string;
}

interface NextStep {
  step: string;
  action: string;
  deadline: string | null;
}

interface ContactInfo {
  support_email: string;
  support_phone: string;
  case_reference: string;
}

interface AppealInformation {
  can_appeal: boolean;
  appeal_deadline: string;
  appeal_instructions: string;
}

interface DecisionResult {
  decision: string;
  decision_summary: string;
  explanation: Explanation;
  next_steps: NextStep[];
  contact_info: ContactInfo;
  additional_resources: string[];
  appeal_information: AppealInformation;
}

// Chat message interface
interface ChatMessage {
  role: 'agent' | 'customer';
  content: string;
  timestamp: Date;
}

// Screen types
type Screen = 'portal' | 'conversation' | 'summary' | 'analysis' | 'decision'

export default function Home() {
  const [currentScreen, setCurrentScreen] = useState<Screen>('portal')
  const [sessionId] = useState(() => `session-${Date.now()}-${Math.random().toString(36).substring(7)}`)

  // Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [currentMessage, setCurrentMessage] = useState('')
  const [isAgentTyping, setIsAgentTyping] = useState(false)

  // Case data state
  const [intakeData, setIntakeData] = useState<IntakeResult | null>(null)
  const [analysisData, setAnalysisData] = useState<AnalysisResult | null>(null)
  const [decisionData, setDecisionData] = useState<DecisionResult | null>(null)

  // Loading states
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [isGettingDecision, setIsGettingDecision] = useState(false)

  // Error states
  const [error, setError] = useState<string | null>(null)

  const chatEndRef = useRef<HTMLDivElement>(null)

  // Auto-scroll chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  // Reset application
  const resetApp = () => {
    setCurrentScreen('portal')
    setChatMessages([])
    setCurrentMessage('')
    setIntakeData(null)
    setAnalysisData(null)
    setDecisionData(null)
    setError(null)
  }

  // Start dispute conversation
  const startDispute = () => {
    setCurrentScreen('conversation')
    setChatMessages([{
      role: 'agent',
      content: 'Hello! I\'m here to help you file a credit card dispute. To get started, please tell me about the transaction you\'d like to dispute. Include details like the merchant name, transaction amount, date, and why you\'re disputing it.',
      timestamp: new Date()
    }])
  }

  // Send message to Customer Intake Agent
  const sendMessage = async () => {
    if (!currentMessage.trim() || currentMessage.length > 500) return

    const userMsg: ChatMessage = {
      role: 'customer',
      content: currentMessage,
      timestamp: new Date()
    }

    setChatMessages(prev => [...prev, userMsg])
    setCurrentMessage('')
    setIsAgentTyping(true)
    setError(null)

    try {
      const result = await callAIAgent(
        currentMessage,
        AGENT_IDS.CUSTOMER_INTAKE,
        { session_id: sessionId, user_id: 'customer-user' }
      )

      if (result.success && result.response) {
        const agentMsg: ChatMessage = {
          role: 'agent',
          content: typeof result.response === 'string'
            ? result.response
            : result.response.result?.case_summary || 'I understand. Please tell me more about the transaction.',
          timestamp: new Date()
        }
        setChatMessages(prev => [...prev, agentMsg])
      } else {
        setError(result.error || 'Failed to send message')
      }
    } catch (err) {
      setError('Network error. Please try again.')
    } finally {
      setIsAgentTyping(false)
    }
  }

  // Generate case summary
  const generateSummary = async () => {
    setIsGeneratingSummary(true)
    setError(null)

    try {
      const conversationText = chatMessages
        .filter(m => m.role === 'customer')
        .map(m => m.content)
        .join(' ')

      const result = await callAIAgent(
        `Generate a complete case summary based on this conversation: ${conversationText}`,
        AGENT_IDS.CUSTOMER_INTAKE,
        { session_id: sessionId, user_id: 'customer-user' }
      )

      if (result.success && result.response?.result) {
        setIntakeData(result.response.result as IntakeResult)
        setCurrentScreen('summary')
      } else {
        setError(result.error || 'Failed to generate summary')
      }
    } catch (err) {
      setError('Failed to generate summary. Please try again.')
    } finally {
      setIsGeneratingSummary(false)
    }
  }

  // Analyze dispute with orchestrator
  const analyzeDispute = async () => {
    if (!intakeData) return

    setIsAnalyzing(true)
    setError(null)

    try {
      const caseDetails = JSON.stringify({
        transaction_details: intakeData.transaction_details,
        dispute_details: intakeData.dispute_details,
        customer_info: intakeData.customer_info
      })

      const result = await callAIAgent(
        `Analyze this dispute case: ${caseDetails}`,
        AGENT_IDS.DISPUTE_ORCHESTRATOR,
        { session_id: sessionId, user_id: 'customer-user' }
      )

      if (result.success && result.response?.result) {
        setAnalysisData(result.response.result as AnalysisResult)
        setCurrentScreen('analysis')
      } else {
        setError(result.error || 'Failed to analyze dispute')
      }
    } catch (err) {
      setError('Failed to analyze dispute. Please try again.')
    } finally {
      setIsAnalyzing(false)
    }
  }

  // Get final decision
  const getDecision = async () => {
    if (!analysisData) return

    setIsGettingDecision(true)
    setError(null)

    try {
      const analysisDetails = JSON.stringify({
        preliminary_recommendation: analysisData.preliminary_recommendation,
        compliance_findings: analysisData.compliance_findings,
        risk_assessment: analysisData.risk_assessment
      })

      const result = await callAIAgent(
        `Generate customer-facing decision based on this analysis: ${analysisDetails}`,
        AGENT_IDS.DECISION_PRESENTER,
        { session_id: sessionId, user_id: 'customer-user' }
      )

      if (result.success && result.response?.result) {
        setDecisionData(result.response.result as DecisionResult)
        setCurrentScreen('decision')
      } else {
        setError(result.error || 'Failed to generate decision')
      }
    } catch (err) {
      setError('Failed to generate decision. Please try again.')
    } finally {
      setIsGettingDecision(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header */}
      <header className="bg-[#1a365d] text-white py-4 px-6 shadow-lg">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Shield className="w-8 h-8" />
            <div>
              <h1 className="text-xl font-bold">SecureBank</h1>
              <p className="text-xs text-slate-300">Credit Card Dispute Resolution</p>
            </div>
          </div>
          {currentScreen !== 'portal' && (
            <Button
              variant="outline"
              size="sm"
              onClick={resetApp}
              className="bg-transparent border-white/30 hover:bg-white/10 text-white"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Start Over
            </Button>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6">
        {/* Screen 1: Dispute Portal (Landing) */}
        {currentScreen === 'portal' && (
          <div className="max-w-3xl mx-auto space-y-6">
            {/* Welcome Card */}
            <Card className="border-t-4 border-t-[#0d9488]">
              <CardHeader className="text-center">
                <div className="flex justify-center mb-4">
                  <div className="w-16 h-16 bg-[#1a365d] rounded-full flex items-center justify-center">
                    <CreditCard className="w-8 h-8 text-white" />
                  </div>
                </div>
                <CardTitle className="text-3xl text-[#1a365d]">Dispute Resolution Portal</CardTitle>
                <CardDescription className="text-base mt-2">
                  We're here to help resolve unauthorized or incorrect charges on your account
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                  <h3 className="font-semibold text-[#1a365d] mb-2 flex items-center gap-2">
                    <Shield className="w-5 h-5 text-[#0d9488]" />
                    Your Protection Matters
                  </h3>
                  <p className="text-sm text-slate-600">
                    Our secure dispute process ensures fair investigation of all claims. Most disputes are resolved within 45 days, with provisional credit issued within 3 business days for eligible cases.
                  </p>
                </div>
                <Button
                  onClick={startDispute}
                  className="w-full bg-[#0d9488] hover:bg-[#0d9488]/90 text-white h-12 text-lg"
                  size="lg"
                >
                  <MessageCircle className="w-5 h-5 mr-2" />
                  Start New Dispute
                </Button>
              </CardContent>
            </Card>

            {/* FAQ Accordion */}
            <Card>
              <CardHeader>
                <CardTitle className="text-xl text-[#1a365d]">Frequently Asked Questions</CardTitle>
              </CardHeader>
              <CardContent>
                <Accordion type="single" collapsible className="w-full">
                  <AccordionItem value="item-1">
                    <AccordionTrigger className="text-[#1a365d] hover:text-[#0d9488]">
                      What types of disputes can I file?
                    </AccordionTrigger>
                    <AccordionContent className="text-slate-600">
                      You can dispute unauthorized transactions, billing errors, goods/services not received, defective merchandise, duplicate charges, and incorrect amounts. Our system will help categorize your dispute during the filing process.
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="item-2">
                    <AccordionTrigger className="text-[#1a365d] hover:text-[#0d9488]">
                      How long does the dispute process take?
                    </AccordionTrigger>
                    <AccordionContent className="text-slate-600">
                      Most disputes are resolved within 45 days. For eligible cases, we may issue provisional credit within 3 business days while investigation continues. You'll receive updates throughout the process.
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="item-3">
                    <AccordionTrigger className="text-[#1a365d] hover:text-[#0d9488]">
                      What information do I need to provide?
                    </AccordionTrigger>
                    <AccordionContent className="text-slate-600">
                      Be prepared to provide: transaction date, merchant name, transaction amount, last 4 digits of your card, and a detailed explanation of why you're disputing the charge. Any supporting documentation (receipts, emails, photos) will strengthen your case.
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="item-4">
                    <AccordionTrigger className="text-[#1a365d] hover:text-[#0d9488]">
                      Will I get my money back?
                    </AccordionTrigger>
                    <AccordionContent className="text-slate-600">
                      Each case is reviewed individually based on evidence and compliance with federal regulations. If your dispute is approved, the full amount will be credited to your account. If denied, you have the right to appeal with additional evidence.
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Screen 2: Conversation Interface */}
        {currentScreen === 'conversation' && (
          <div className="max-w-4xl mx-auto">
            <Card className="h-[calc(100vh-200px)] flex flex-col">
              <CardHeader className="bg-[#1a365d] text-white rounded-t-lg">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <MessageCircle className="w-5 h-5" />
                      Dispute Intake Interview
                    </CardTitle>
                    <CardDescription className="text-slate-300 mt-1">
                      Step 1 of 3: Share your dispute details
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className="bg-[#0d9488] text-white border-[#0d9488]">
                    Active
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="flex-1 overflow-hidden p-0 flex flex-col">
                {/* Chat Messages */}
                <ScrollArea className="flex-1 p-6">
                  <div className="space-y-4">
                    {chatMessages.map((msg, idx) => (
                      <div
                        key={idx}
                        className={cn(
                          "flex gap-3",
                          msg.role === 'customer' ? 'justify-end' : 'justify-start'
                        )}
                      >
                        {msg.role === 'agent' && (
                          <div className="w-8 h-8 rounded-full bg-[#0d9488] flex items-center justify-center flex-shrink-0">
                            <Shield className="w-4 h-4 text-white" />
                          </div>
                        )}
                        <div
                          className={cn(
                            "max-w-[70%] rounded-lg px-4 py-3",
                            msg.role === 'agent'
                              ? 'bg-blue-50 border border-blue-200 text-slate-800'
                              : 'bg-slate-200 border border-slate-300 text-slate-800'
                          )}
                        >
                          <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                          <p className="text-xs text-slate-500 mt-1">
                            {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                        {msg.role === 'customer' && (
                          <div className="w-8 h-8 rounded-full bg-slate-400 flex items-center justify-center flex-shrink-0">
                            <User className="w-4 h-4 text-white" />
                          </div>
                        )}
                      </div>
                    ))}

                    {isAgentTyping && (
                      <div className="flex gap-3 justify-start">
                        <div className="w-8 h-8 rounded-full bg-[#0d9488] flex items-center justify-center">
                          <Shield className="w-4 h-4 text-white" />
                        </div>
                        <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3">
                          <div className="flex gap-1">
                            <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                            <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                            <div className="w-2 h-2 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                          </div>
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>
                </ScrollArea>

                {/* Error Message */}
                {error && (
                  <div className="px-6 pb-2">
                    <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 flex-shrink-0" />
                      <p className="text-sm text-red-800">{error}</p>
                    </div>
                  </div>
                )}

                {/* Input Area */}
                <div className="p-6 border-t bg-slate-50">
                  <div className="flex gap-3">
                    <div className="flex-1 relative">
                      <Input
                        value={currentMessage}
                        onChange={(e) => setCurrentMessage(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault()
                            sendMessage()
                          }
                        }}
                        placeholder="Type your message... (max 500 characters)"
                        disabled={isAgentTyping}
                        className="pr-16 bg-white"
                        maxLength={500}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                        {currentMessage.length}/500
                      </span>
                    </div>
                    <Button
                      onClick={sendMessage}
                      disabled={!currentMessage.trim() || isAgentTyping || currentMessage.length > 500}
                      className="bg-[#0d9488] hover:bg-[#0d9488]/90"
                    >
                      <Send className="w-4 h-4" />
                    </Button>
                  </div>

                  {chatMessages.length >= 4 && (
                    <div className="mt-4">
                      <Button
                        onClick={generateSummary}
                        disabled={isGeneratingSummary}
                        className="w-full bg-[#1a365d] hover:bg-[#1a365d]/90"
                      >
                        {isGeneratingSummary ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Generating Summary...
                          </>
                        ) : (
                          <>
                            <FileText className="w-4 h-4 mr-2" />
                            Generate Case Summary
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Screen 3: Case Summary */}
        {currentScreen === 'summary' && intakeData && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <span>Step 2 of 3:</span>
              <ChevronRight className="w-4 h-4" />
              <span className="text-[#1a365d] font-medium">Review Case Summary</span>
            </div>

            {/* Case Details Card */}
            <Card className="border-l-4 border-l-[#0d9488]">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-2xl text-[#1a365d]">Case Summary</CardTitle>
                    <CardDescription className="mt-1">
                      Please review the details below for accuracy
                    </CardDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentScreen('conversation')}
                    className="text-[#0d9488] border-[#0d9488] hover:bg-[#0d9488]/10"
                  >
                    <Edit className="w-4 h-4 mr-2" />
                    Edit
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Transaction Details */}
                <div>
                  <h3 className="font-semibold text-[#1a365d] mb-3 flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-[#0d9488]" />
                    Transaction Details
                  </h3>
                  <div className="bg-slate-50 rounded-lg p-4 grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Merchant</p>
                      <p className="font-medium text-slate-800">{intakeData.transaction_details.merchant_name}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Amount</p>
                      <p className="font-medium text-slate-800 flex items-center gap-1">
                        <DollarSign className="w-4 h-4" />
                        {intakeData.transaction_details.transaction_amount.toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Date</p>
                      <p className="font-medium text-slate-800 flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        {intakeData.transaction_details.transaction_date}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Card Ending</p>
                      <p className="font-medium text-slate-800">**** {intakeData.transaction_details.card_last_four}</p>
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Dispute Details */}
                <div>
                  <h3 className="font-semibold text-[#1a365d] mb-3 flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-[#0d9488]" />
                    Dispute Information
                  </h3>
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Category</p>
                      <Badge variant="outline" className="border-[#0d9488] text-[#0d9488]">
                        {intakeData.dispute_details.dispute_category}
                      </Badge>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Reason</p>
                      <p className="text-sm text-slate-800">{intakeData.dispute_details.dispute_reason}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Customer Statement</p>
                      <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                        <p className="text-sm text-slate-800 whitespace-pre-wrap">
                          {intakeData.dispute_details.customer_narrative}
                        </p>
                      </div>
                    </div>
                    {intakeData.dispute_details.supporting_evidence.length > 0 && (
                      <div>
                        <p className="text-xs text-slate-500 mb-2">Supporting Evidence</p>
                        <ul className="space-y-1">
                          {intakeData.dispute_details.supporting_evidence.map((evidence, idx) => (
                            <li key={idx} className="text-sm text-slate-800 flex items-start gap-2">
                              <CheckCircle className="w-4 h-4 text-[#0d9488] mt-0.5 flex-shrink-0" />
                              {evidence}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                <Separator />

                {/* Customer Info */}
                <div>
                  <h3 className="font-semibold text-[#1a365d] mb-3 flex items-center gap-2">
                    <User className="w-5 h-5 text-[#0d9488]" />
                    Contact Information
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="flex items-center gap-2 text-sm">
                      <User className="w-4 h-4 text-slate-500" />
                      <span className="text-slate-800">{intakeData.customer_info.customer_name}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <Mail className="w-4 h-4 text-slate-500" />
                      <span className="text-slate-800">{intakeData.customer_info.contact_email}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <Phone className="w-4 h-4 text-slate-500" />
                      <span className="text-slate-800">{intakeData.customer_info.contact_phone}</span>
                    </div>
                  </div>
                </div>
              </CardContent>
              <CardFooter className="bg-slate-50">
                <Button
                  onClick={analyzeDispute}
                  disabled={isAnalyzing}
                  className="w-full bg-[#0d9488] hover:bg-[#0d9488]/90 h-12"
                  size="lg"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                      Analyzing Dispute...
                    </>
                  ) : (
                    <>
                      Analyze Dispute
                      <ChevronRight className="w-5 h-5 ml-2" />
                    </>
                  )}
                </Button>
              </CardFooter>
            </Card>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-800">{error}</p>
              </div>
            )}
          </div>
        )}

        {/* Screen 4: Analysis Results */}
        {currentScreen === 'analysis' && analysisData && (
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <span>Step 3 of 3:</span>
              <ChevronRight className="w-4 h-4" />
              <span className="text-[#1a365d] font-medium">Analysis Results</span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left Column: Transaction Findings */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-xl text-[#1a365d] flex items-center gap-2">
                    <FileText className="w-5 h-5 text-[#0d9488]" />
                    Transaction Records
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="bg-slate-50 rounded-lg p-4">
                    <p className="text-sm text-slate-600 mb-2">Records Found</p>
                    <p className="text-2xl font-bold text-[#1a365d]">
                      {analysisData.transaction_findings.records_found}
                    </p>
                  </div>

                  <div>
                    <p className="text-sm font-medium text-slate-700 mb-2">Account Status</p>
                    <p className="text-sm text-slate-600 bg-slate-50 rounded-lg p-3 border border-slate-200">
                      {analysisData.transaction_findings.account_status}
                    </p>
                  </div>

                  {analysisData.transaction_findings.transaction_details &&
                   Object.keys(analysisData.transaction_findings.transaction_details).length > 0 && (
                    <div>
                      <p className="text-sm font-medium text-slate-700 mb-2">Transaction Details</p>
                      <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
                        <pre className="text-xs text-slate-600 overflow-auto">
                          {JSON.stringify(analysisData.transaction_findings.transaction_details, null, 2)}
                        </pre>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Right Column: Compliance Findings */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-xl text-[#1a365d] flex items-center gap-2">
                    <Shield className="w-5 h-5 text-[#0d9488]" />
                    SOP Compliance
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <p className="text-sm text-slate-600 mb-2">Eligibility Status</p>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-base px-3 py-1",
                        analysisData.compliance_findings.decision === 'approved'
                          ? 'bg-green-50 border-green-500 text-green-700'
                          : analysisData.compliance_findings.decision === 'denied'
                          ? 'bg-red-50 border-red-500 text-red-700'
                          : 'bg-yellow-50 border-yellow-500 text-yellow-700'
                      )}
                    >
                      {analysisData.compliance_findings.decision.toUpperCase()}
                    </Badge>
                  </div>

                  <div>
                    <p className="text-sm font-medium text-slate-700 mb-2">Justification</p>
                    <p className="text-sm text-slate-600 bg-slate-50 rounded-lg p-3 border border-slate-200">
                      {analysisData.compliance_findings.justification}
                    </p>
                  </div>

                  {analysisData.compliance_findings.sop_references.length > 0 && (
                    <div>
                      <p className="text-sm font-medium text-slate-700 mb-2">SOP References</p>
                      <ul className="space-y-1">
                        {analysisData.compliance_findings.sop_references.map((ref, idx) => (
                          <li key={idx} className="text-sm text-slate-600 flex items-start gap-2">
                            <CheckCircle className="w-4 h-4 text-[#0d9488] mt-0.5 flex-shrink-0" />
                            {String(ref)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Risk Assessment */}
            <Card className="border-l-4 border-l-yellow-500">
              <CardHeader>
                <CardTitle className="text-xl text-[#1a365d] flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 text-yellow-600" />
                  Risk Assessment
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="text-sm text-slate-600 mb-2">Risk Level</p>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-base px-3 py-1",
                      analysisData.risk_assessment.risk_level === 'low'
                        ? 'bg-green-50 border-green-500 text-green-700'
                        : analysisData.risk_assessment.risk_level === 'medium'
                        ? 'bg-yellow-50 border-yellow-500 text-yellow-700'
                        : 'bg-red-50 border-red-500 text-red-700'
                    )}
                  >
                    {analysisData.risk_assessment.risk_level.toUpperCase()}
                  </Badge>
                </div>

                <div>
                  <p className="text-sm font-medium text-slate-700 mb-2">Risk Factors</p>
                  <ul className="space-y-2">
                    {analysisData.risk_assessment.factors.map((factor, idx) => (
                      <li key={idx} className="text-sm text-slate-600 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-yellow-600 mt-0.5 flex-shrink-0" />
                        {factor}
                      </li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>

            {/* Preliminary Recommendation */}
            <Card>
              <CardHeader>
                <CardTitle className="text-xl text-[#1a365d]">Preliminary Recommendation</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
                  <p className="font-semibold text-blue-900 mb-2">
                    {analysisData.preliminary_recommendation.toUpperCase()}
                  </p>
                  <p className="text-sm text-blue-800">
                    {analysisData.recommendation_reasoning}
                  </p>
                </div>

                {analysisData.next_steps.length > 0 && (
                  <div>
                    <p className="text-sm font-medium text-slate-700 mb-2">Next Steps</p>
                    <ul className="space-y-2">
                      {analysisData.next_steps.map((step, idx) => (
                        <li key={idx} className="text-sm text-slate-600 flex items-start gap-2">
                          <ChevronRight className="w-4 h-4 text-[#0d9488] mt-0.5 flex-shrink-0" />
                          {step}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
              <CardFooter className="bg-slate-50">
                <Button
                  onClick={getDecision}
                  disabled={isGettingDecision}
                  className="w-full bg-[#0d9488] hover:bg-[#0d9488]/90 h-12"
                  size="lg"
                >
                  {isGettingDecision ? (
                    <>
                      <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                      Generating Decision...
                    </>
                  ) : (
                    <>
                      Get Final Decision
                      <ChevronRight className="w-5 h-5 ml-2" />
                    </>
                  )}
                </Button>
              </CardFooter>
            </Card>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-800">{error}</p>
              </div>
            )}
          </div>
        )}

        {/* Screen 5: Decision Screen */}
        {currentScreen === 'decision' && decisionData && (
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Decision Banner */}
            <Card
              className={cn(
                "border-t-8",
                decisionData.decision.toLowerCase() === 'approved'
                  ? 'border-t-green-500 bg-gradient-to-br from-green-50 to-white'
                  : decisionData.decision.toLowerCase() === 'denied'
                  ? 'border-t-red-500 bg-gradient-to-br from-red-50 to-white'
                  : 'border-t-yellow-500 bg-gradient-to-br from-yellow-50 to-white'
              )}
            >
              <CardHeader className="text-center pb-6">
                <div className="flex justify-center mb-4">
                  <div
                    className={cn(
                      "w-20 h-20 rounded-full flex items-center justify-center",
                      decisionData.decision.toLowerCase() === 'approved'
                        ? 'bg-green-500'
                        : decisionData.decision.toLowerCase() === 'denied'
                        ? 'bg-red-500'
                        : 'bg-yellow-500'
                    )}
                  >
                    {decisionData.decision.toLowerCase() === 'approved' ? (
                      <CheckCircle className="w-10 h-10 text-white" />
                    ) : decisionData.decision.toLowerCase() === 'denied' ? (
                      <XCircle className="w-10 h-10 text-white" />
                    ) : (
                      <AlertCircle className="w-10 h-10 text-white" />
                    )}
                  </div>
                </div>
                <CardTitle className="text-3xl text-[#1a365d] mb-2">
                  Dispute {decisionData.decision.charAt(0).toUpperCase() + decisionData.decision.slice(1)}
                </CardTitle>
                <CardDescription className="text-base text-slate-700">
                  {decisionData.decision_summary}
                </CardDescription>
              </CardHeader>
            </Card>

            {/* Explanation Panel */}
            <Card>
              <CardHeader>
                <CardTitle className="text-xl text-[#1a365d]">Decision Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="text-sm font-medium text-slate-700 mb-2">Explanation</p>
                  <p className="text-sm text-slate-600 bg-slate-50 rounded-lg p-4 border border-slate-200">
                    {decisionData.explanation.customer_friendly_reason}
                  </p>
                </div>

                <div>
                  <p className="text-sm font-medium text-slate-700 mb-3">Key Factors</p>
                  <ul className="space-y-2">
                    {decisionData.explanation.key_factors.map((factor, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle className="w-4 h-4 text-[#0d9488] mt-0.5 flex-shrink-0" />
                        <span className="text-sm text-slate-600">{factor}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-blue-50 rounded-lg p-4 border border-blue-200 flex items-start gap-2">
                  <Clock className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-blue-900 mb-1">Timeline</p>
                    <p className="text-sm text-blue-800">{decisionData.explanation.timeline}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Next Steps */}
            <Card>
              <CardHeader>
                <CardTitle className="text-xl text-[#1a365d]">What Happens Next</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {decisionData.next_steps.map((step, idx) => (
                    <div key={idx} className="flex gap-4">
                      <div className="flex-shrink-0">
                        <div className="w-8 h-8 rounded-full bg-[#0d9488] text-white flex items-center justify-center font-bold text-sm">
                          {idx + 1}
                        </div>
                      </div>
                      <div className="flex-1">
                        <h4 className="font-semibold text-[#1a365d] mb-1">{step.step}</h4>
                        <p className="text-sm text-slate-600 mb-1">{step.action}</p>
                        {step.deadline && (
                          <p className="text-xs text-slate-500 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {step.deadline}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Contact Info & Reference */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg text-[#1a365d]">Contact Support</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-2 text-sm">
                    <Mail className="w-4 h-4 text-slate-500" />
                    <span className="text-slate-800">{decisionData.contact_info.support_email}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Phone className="w-4 h-4 text-slate-500" />
                    <span className="text-slate-800">{decisionData.contact_info.support_phone}</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg text-[#1a365d]">Case Reference</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                    <p className="text-xs text-slate-500 mb-1">Reference Number</p>
                    <p className="text-lg font-mono font-bold text-[#1a365d]">
                      {decisionData.contact_info.case_reference}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Appeal Information */}
            {decisionData.appeal_information.can_appeal && (
              <Card className="border-l-4 border-l-blue-500">
                <CardHeader>
                  <CardTitle className="text-xl text-[#1a365d] flex items-center gap-2">
                    <FileText className="w-5 h-5 text-blue-600" />
                    Appeal Options
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
                    <p className="text-sm font-medium text-blue-900 mb-1">Appeal Deadline</p>
                    <p className="text-sm text-blue-800">{decisionData.appeal_information.appeal_deadline}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-700 mb-2">How to Appeal</p>
                    <p className="text-sm text-slate-600">{decisionData.appeal_information.appeal_instructions}</p>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Additional Resources */}
            {decisionData.additional_resources.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg text-[#1a365d]">Additional Resources</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {decisionData.additional_resources.map((resource, idx) => (
                      <li key={idx}>
                        <a
                          href={resource}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-[#0d9488] hover:text-[#0d9488]/80 underline flex items-center gap-1"
                        >
                          {resource}
                          <ChevronRight className="w-3 h-3" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            {/* Start New Dispute */}
            <Card className="bg-slate-50">
              <CardContent className="pt-6">
                <Button
                  onClick={resetApp}
                  variant="outline"
                  className="w-full border-[#1a365d] text-[#1a365d] hover:bg-[#1a365d] hover:text-white h-12"
                  size="lg"
                >
                  Start New Dispute
                </Button>
              </CardContent>
            </Card>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-[#1a365d] text-white py-6 mt-12">
        <div className="max-w-7xl mx-auto px-6 text-center">
          <p className="text-sm text-slate-300">
            SecureBank Dispute Resolution System - Your Protection is Our Priority
          </p>
          <p className="text-xs text-slate-400 mt-2">
            All disputes are handled in accordance with federal regulations and bank policies
          </p>
        </div>
      </footer>
    </div>
  )
}
